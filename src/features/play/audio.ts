type SpeechWindow = Window & typeof globalThis;

let currentAudio: HTMLAudioElement | null = null;
let currentUtterance: SpeechSynthesisUtterance | null = null;
let soundContext: AudioContext | null = null;
let playbackId = 0;
const cancellations = new Set<() => void>();

const isCurrent = (id: number) => id === playbackId;

export function stopAudio(): void {
  playbackId++;
  for (const cancel of [...cancellations]) cancel();
  const audio = currentAudio;
  currentAudio = null;
  if (audio) {
    audio.onended = null;
    audio.onerror = null;
    audio.onplaying = null;
    audio.onwaiting = null;
    audio.onstalled = null;
    audio.pause();
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    currentUtterance = null;
    window.speechSynthesis.cancel();
  }
}

function getSpeechSynthesis(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return null;
  return (window as SpeechWindow).speechSynthesis;
}

function waitForVoices(synthesis: SpeechSynthesis, id: number): Promise<SpeechSynthesisVoice[]> {
  const voices = synthesis.getVoices();
  if (voices.length || !isCurrent(id)) return Promise.resolve(voices);

  // Some browsers return an empty list until voiceschanged fires after the page loads.
  return new Promise(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      synthesis.removeEventListener('voiceschanged', onVoicesChanged);
      cancellations.delete(finish);
      resolve(synthesis.getVoices());
    };
    const onVoicesChanged = () => finish();
    const timer = window.setTimeout(finish, 1200);
    cancellations.add(finish);
    synthesis.addEventListener('voiceschanged', onVoicesChanged, { once: true });
  });
}

function startSpeech(text: string, lang: string, slow: boolean, id: number): Promise<void> {
  const synthesis = getSpeechSynthesis();
  if (!synthesis) return Promise.reject(new Error('الصوت غير متاح في المتصفح. جرّب زر الصوت مرة أخرى أو شغّل صوت الجهاز.'));

  return waitForVoices(synthesis, id).then(voices => {
    if (!isCurrent(id)) return;
    if (!voices.length) throw new Error('المتصفح لا يوفّر صوتًا لهذه الصفحة. جرّب تشغيل صوت الجهاز أو متصفحًا آخر.');

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'ar' ? 'ar-EG' : 'en-US';
    utterance.rate = slow ? 0.6 : 0.85;
    const matches = (item: SpeechSynthesisVoice) => item.lang.toLowerCase().startsWith(lang.toLowerCase());
    const voice = voices.find(item => item.localService && matches(item)) ?? voices.find(matches);
    if (!voice) throw new Error(lang === 'ar'
      ? 'الصوت العربي مش متاح على الجهاز. أضف صوتًا عربيًا في إعدادات الجهاز أو اطلب من المعلّم تسجيل الكلمة.'
      : 'الصوت الإنجليزي مش متاح على الجهاز. أضف صوتًا إنجليزيًا أو اطلب من المعلّم تسجيل الكلمة.');
    utterance.voice = voice;
    currentUtterance = utterance;

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cancellations.delete(cancel);
        if (currentUtterance === utterance) currentUtterance = null;
        utterance.onend = null;
        utterance.onerror = null;
        if (!isCurrent(id)) { resolve(); return; }
        if (error) reject(error); else resolve();
      };
      const cancel = () => finish();
      const timer = window.setTimeout(() => finish(new Error('الصوت اتأخر. اضغط زر اسمع الكلمة للمحاولة مرة أخرى.')), 30000);
      cancellations.add(cancel);
      utterance.onend = () => finish();
      utterance.onerror = event => {
        // cancel/interrupted are expected when the learner changes words or taps replay.
        if (!isCurrent(id) || event.error === 'canceled' || event.error === 'interrupted') finish();
        else finish(new Error('تعذّر تشغيل الصوت. تأكد من صوت الجهاز واضغط اسمع الكلمة مرة أخرى.'));
      };
      synthesis.resume();
      synthesis.speak(utterance);
    });
  });
}

export function speak(text: string, lang = 'ar', slow = false): Promise<void> {
  stopAudio();
  return startSpeech(text, lang, slow, playbackId);
}

export function playWord(text: string, lang: string, recording?: string, slow = false): Promise<void> {
  stopAudio();
  const id = playbackId;
  if (!recording) return startSpeech(text, lang, slow, id);

  return new Promise<void>((resolve, reject) => {
    const audio = new Audio(recording);
    currentAudio = audio;
    audio.playbackRate = slow ? 0.65 : 1;
    let fallbackStarted = false;
    let timer: number | undefined;
    const clearWatchdog = () => { window.clearTimeout(timer); timer = undefined; };
    const clearRecording = () => {
      clearWatchdog();
      audio.onerror = null;
      audio.onended = null;
      audio.onplaying = null;
      audio.onwaiting = null;
      audio.onstalled = null;
      cancellations.delete(cancel);
    };
    const cancel = () => { clearRecording(); resolve(); };
    cancellations.add(cancel);
    const fallbackToSpeech = () => {
      if (!isCurrent(id) || fallbackStarted) return;
      fallbackStarted = true;
      clearRecording();
      audio.pause();
      if (currentAudio === audio) currentAudio = null;
      void startSpeech(text, lang, slow, id).then(resolve, reject);
    };
    // Bound only startup and buffering stalls, never the duration of a healthy recording.
    const watchForStall = () => { clearWatchdog(); timer = window.setTimeout(fallbackToSpeech, 15000); };
    audio.onended = () => { clearRecording(); if (currentAudio === audio) currentAudio = null; if (isCurrent(id)) resolve(); };
    audio.onerror = fallbackToSpeech;
    audio.onplaying = clearWatchdog;
    audio.onwaiting = watchForStall;
    audio.onstalled = watchForStall;
    watchForStall();
    try { void audio.play().then(clearWatchdog, fallbackToSpeech); } catch { fallbackToSpeech(); }
  });
}

export function chime(): void {
  try {
    soundContext ??= new AudioContext();
    void soundContext.resume();
    const gain = soundContext.createGain();
    gain.connect(soundContext.destination);
    gain.gain.setValueAtTime(0.07, soundContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, soundContext.currentTime + 0.4);
    for (const [index, frequency] of [523.25, 659.25, 783.99].entries()) {
      const oscillator = soundContext.createOscillator();
      oscillator.frequency.value = frequency;
      oscillator.connect(gain);
      oscillator.start(soundContext.currentTime + index * 0.08);
      oscillator.stop(soundContext.currentTime + 0.4);
    }
  } catch { /* Audio may be unavailable until a user gesture. */ }
}

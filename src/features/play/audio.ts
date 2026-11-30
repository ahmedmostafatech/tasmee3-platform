let currentAudio: HTMLAudioElement | null = null;
let soundContext: AudioContext | null = null;

export function stopAudio(): void {
  currentAudio?.pause();
  currentAudio = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

export function speak(text: string, lang = 'ar', slow = false): void {
  stopAudio();
  if (!('speechSynthesis' in window)) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang === 'ar' ? 'ar-EG' : 'en-US';
  utterance.rate = slow ? 0.6 : 0.85;
  // Prefer an on-device voice; no third-party TTS service is integrated.
  const voices = speechSynthesis.getVoices();
  const voice = voices.find(item => item.localService && item.lang.startsWith(lang));
  if (voice) utterance.voice = voice;
  speechSynthesis.speak(utterance);
}

export function playWord(text: string, lang: string, recording?: string, slow = false): void {
  stopAudio();
  if (!recording) { speak(text, lang, slow); return; }
  const audio = new Audio(recording);
  currentAudio = audio;
  audio.playbackRate = slow ? 0.65 : 1;
  audio.onerror = () => { if (currentAudio === audio) speak(text, lang, slow); };
  void audio.play().catch(() => { if (currentAudio === audio) speak(text, lang, slow); });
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

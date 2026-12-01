import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { studentText } from '@/i18n/student';
import { useStudent } from '../student/StudentContext';
import { mediaUrl } from '../student/api';
import type { Assignment, Attempt, StudentDashboard, Word } from '../student/types';
import { answerLetters, normalizeAnswer, shuffle, starsFor } from './engine';
import { chime, playWord, speak, stopAudio } from './audio';
import { LetterBoard } from './LetterBoard';
import { useMicrophone } from './useMicrophone';
import { useMicrophonePolicy } from './useMicrophonePolicy';
import { normalizePracticeSettings } from '@/features/practice/settings';
import { useStudentProgress } from '@/features/live/useStudentProgress';
import { difficultWordsFor, needsWordPractice } from '@/features/practice/difficultWords';

export default function PlayPage() {
  const { assignmentId } = useParams();
  const [params] = useSearchParams();
  const { dashboard } = useStudent();
  const assignment = dashboard?.assignments.find(item => item.id === assignmentId);
  if (!assignment || !dashboard) return <div className="kid-card"><p>الدرس مش موجود دلوقتي</p><Link className="kid-button" to="/student">دروسي</Link></div>;
  const kind = params.get('difficult') === '1' ? 'difficult' : params.get('review') === '1' ? 'due' : 'all';
  return <PlaySelection key={`${assignment.id}:${kind}`} assignment={assignment} dashboard={dashboard} kind={kind} />;
}

function PlaySelection({ assignment, dashboard, kind }: { assignment: Assignment; dashboard: StudentDashboard; kind: 'difficult' | 'due' | 'all' }) {
  // Keep this round intact when saving an answer updates the dashboard's review set.
  const [words] = useState(() => kind === 'difficult' ? difficultWordsFor(assignment, dashboard)
    : kind === 'due' ? assignment.lesson.words.filter(word => dashboard.dueWordIds.includes(word.id)) : assignment.lesson.words);
  if (!words.length) return <div className="kid-card"><p>{kind === 'difficult' ? 'كلماتك تمام! مفيش كلمات صعبة محتاجة مراجعة دلوقتي 🌟' : 'مفيش كلمات جاهزة للعب دلوقتي'}</p><Link className="kid-button" to="/student">دروسي</Link></div>;
  return <PlaySession assignment={assignment} initialWords={words} strict={dashboard.strictArabic} difficult={kind === 'difficult'} />;
}

function PlaySession({ assignment, initialWords, strict, difficult }: { assignment: Assignment; initialWords: Word[]; strict: boolean; difficult: boolean }) {
  const [words, setWords] = useState(initialWords);
  const [isDifficult, setIsDifficult] = useState(difficult);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Attempt[]>([]);
  const [round, setRound] = useState(0);
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());
  const settings = normalizePracticeSettings(assignment.lesson.practice_settings);
  const { report } = useStudentProgress(assignment.id, sessionId);
  const progress = useRef({ hintsUsed: 0, mistakes: 0, helpCounts: { letter_hint: 0, listen: 0, slow_listen: 0, microphone: 0 } });
  const recordProgress = (wordId: string, wordIndex: number, status: 'answering' | 'word_complete' | 'completed', values?: { hints: number; mistakes: number }, help?: 'letter_hint' | 'listen' | 'slow_listen' | 'microphone') => {
    if (help) progress.current.helpCounts[help]++;
    report({ wordId, wordIndex, totalWords: words.length, completedWords: status === 'answering' ? wordIndex : wordIndex + 1,
      status, hintsUsed: progress.current.hintsUsed + (values?.hints ?? 0), mistakes: progress.current.mistakes + (values?.mistakes ?? 0), helpCounts: { ...progress.current.helpCounts } });
  };
  const done = index >= words.length;
  const { pending, syncError, muted, dashboard } = useStudent();
  const difficultIds = new Set(dashboard ? difficultWordsFor(assignment, dashboard).map(word => word.id) : []);
  for (const result of results) {
    if (needsWordPractice(result)) difficultIds.add(result.wordId);
    else difficultIds.delete(result.wordId);
  }
  const difficultWords = assignment.lesson.words.filter(word => !word.archived && difficultIds.has(word.id));
  const restart = () => {
    progress.current = { hintsUsed: 0, mistakes: 0, helpCounts: { letter_hint: 0, listen: 0, slow_listen: 0, microphone: 0 } };
    setSessionId(crypto.randomUUID()); setResults([]); setIndex(0); setRound(value => value + 1);
  };
  const t = studentText.ar;
  return <main>
    <h1 className="text-center">{assignment.lesson.title}</h1>
    {isDifficult && <p className="text-center mb-4">🌱 نراجع الكلمات الصعبة سوا</p>}
    {!done ? <>
      <div className="play-progress" aria-label={`الكلمة ${index + 1} من ${words.length}`}>
        {words.map((word, position) => <span key={word.id} className="play-dot" data-complete={position < index}
          aria-current={position === index ? 'step' : undefined} />)}
      </div>
      <WordRound key={`${round}:${index}`} word={words[index]} words={assignment.lesson.words} assignment={assignment} strict={strict}
        onProgress={(values, help, complete) => recordProgress(words[index].id, index, complete ? 'word_complete' : 'answering', values, help)}
        onNext={attempt => {
          if (index + 1 === words.length) recordProgress(words[index].id, index, 'completed', attempt);
          progress.current.hintsUsed += attempt.hints; progress.current.mistakes += attempt.mistakes;
          setResults(current => [...current, attempt]); setIndex(value => value + 1);
        }} />
    </> : <section className="kid-card play-result">
      <div aria-hidden="true" className="student-mascot">🦉</div>
      <h2>{t.done}</h2>
      <p className="reward-stars" aria-label={`${starsFor(results)} نجوم من 3`}>{'⭐'.repeat(starsFor(results))}{'☆'.repeat(3 - starsFor(results))}</p>
      <p role="status">{pending || syncError ? t.pending : t.saved}</p>
      {settings.allow_audio && <button className="kid-button kid-quiet" disabled={muted} onClick={() => { void speak(t.done).catch(() => undefined); }}>🔊 اسمعني</button>}
      <div className="play-controls">
        {difficultWords.length > 0 && <button className="kid-button" onClick={() => {
          setWords(difficultWords); setIsDifficult(true); restart();
        }}>إعادة تدريب الكلمات الصعبة</button>}
        <button className="kid-button" onClick={restart}>نلعب تاني</button>
        <Link className="kid-button kid-quiet" to="/student">دروسي</Link>
      </div>
    </section>}
  </main>;
}

function WordRound({ word, words, assignment, strict, onNext, onProgress }: {
  word: Word; words: Word[]; assignment: Assignment; strict: boolean; onNext: (attempt: Attempt) => void;
  onProgress: (values: { hints: number; mistakes: number }, help?: 'letter_hint' | 'listen' | 'slow_listen' | 'microphone', complete?: boolean) => void;
}) {
  const { user } = useAuth();
  const { save, muted } = useStudent();
  const [typed, setTyped] = useState('');
  const [mistakes, setMistakes] = useState(0);
  const [hints, setHints] = useState(0);
  const [tries, setTries] = useState(0);
  const [used, setUsed] = useState<number[]>([]);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState<Attempt | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [audioError, setAudioError] = useState('');
  const settings = normalizePracticeSettings(assignment.lesson.practice_settings);
  const [wiggle, setWiggle] = useState(0);
  const [options] = useState(() => {
    const visual = (item: Word) => item.image_path || item.emoji;
    const key = (item: Word) => assignment.mode === 'pick_picture' ? visual(item) : normalizeAnswer(item.text, item.lang, strict);
    const others = shuffle(words.filter(item => item.id !== word.id && key(item) && key(item) !== key(word)))
      .filter((item, index, array) => array.findIndex(other => key(other) === key(item)) === index).slice(0, 3);
    return shuffle([word, ...others]);
  });
  const busy = useRef(false);
  const nextClicked = useRef(false);
  const pendingAttempt = useRef<Attempt | null>(null);
  const started = useRef(performance.now());
  const active = useRef(true);
  const input = useRef<HTMLInputElement>(null);
  const muteRef = useRef(muted);
  muteRef.current = muted;
  const progressRef = useRef(onProgress);
  progressRef.current = onProgress;
  const valuesRef = useRef({ hints, mistakes });
  valuesRef.current = { hints, mistakes };
  const play = (slow = false, automatic = false) => {
    if (muted || !settings.allow_audio || (slow && !settings.allow_slow_audio)) return;
    setAudioError('');
    if (!automatic) progressRef.current(valuesRef.current, slow ? 'slow_listen' : 'listen', !!saved);
    void playWord(word.text, word.lang, mediaUrl(word.audio_path), slow).catch(error => {
      if (active.current) setAudioError(error instanceof Error ? error.message : 'تعذّر تشغيل الصوت. اضغط اسمع الكلمة للمحاولة مرة أخرى.');
    });
  };
  const t = studentText.ar;
  const target = normalizeAnswer(word.text, word.lang, strict);
  const letters = answerLetters(word.text, word.lang, strict);
  const isPick = (assignment.mode === 'pick_word' || assignment.mode === 'pick_picture') && options.length > 1
    && (assignment.mode !== 'pick_picture' || !!(word.emoji || word.image_path));

  useEffect(() => {
    active.current = true;
    progressRef.current({ hints: 0, mistakes: 0 });
    if (!muteRef.current && settings.allow_audio && settings.auto_play_audio) {
      void playWord(word.text, word.lang, mediaUrl(word.audio_path), settings.allow_slow_audio).catch(error => {
        if (active.current) setAudioError(error instanceof Error ? error.message : 'اضغط اسمع الكلمة لتشغيل الصوت.');
      });
    }
    return () => { active.current = false; stopAudio(); };
  }, [word.id, word.text, word.lang, word.audio_path, settings.allow_audio, settings.auto_play_audio, settings.allow_slow_audio]);

  const celebrate = async () => {
    if (!muted && settings.allow_audio) chime();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const { default: confetti } = await import('canvas-confetti');
      if (active.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        confetti({ particleCount: 45, spread: 65, origin: { y: 0.65 }, disableForReducedMotion: true, colors: ['#7c5cff', '#19b5a5', '#ffc93c'] });
      }
    }
  };

  const finish = async (answer: string, correct: boolean, nextMistakes = mistakes, nextHints = hints) => {
    if (busy.current || saved) return;
    busy.current = true; setSaving(true); setSaveError(false); microphone.stop();
    const attempt = pendingAttempt.current ?? {
      id: crypto.randomUUID(), userId: user!.id, wordId: word.id, assignmentId: assignment.id,
      mode: assignment.mode, typed: answer, correct, mistakes: nextMistakes, hints: nextHints,
      ms: Math.min(86400000, Math.round(performance.now() - started.current)),
    };
    pendingAttempt.current = attempt;
    try {
      await save(attempt);
      if (!active.current) return;
      setSaved(attempt);
      progressRef.current({ hints: attempt.hints, mistakes: attempt.mistakes }, undefined, true);
      setMessage(attempt.correct ? t.correct : 'شاطر إنك حاولت! نشوف الكلمة سوا');
      if (attempt.correct) void celebrate().catch(() => undefined);
    } catch { if (active.current) setSaveError(true); }
    finally { busy.current = false; if (active.current) setSaving(false); }
  };

  const acceptInput = (value: string, tile?: number) => {
    if (busy.current || saved || pendingAttempt.current) return;
    const answer = value.normalize('NFC').slice(0, 160);
    if (assignment.mode !== 'exam' && !target.startsWith(normalizeAnswer(answer, word.lang, strict))) {
      progressRef.current({ hints, mistakes: mistakes + 1 });
      setMistakes(count => count + 1); setMessage(t.gentle); setWiggle(count => count + 1); return;
    }
    setTyped(answer); setMessage('');
    if (tile !== undefined) setUsed(current => [...current, tile]);
    if (assignment.mode !== 'exam' && normalizeAnswer(answer, word.lang, strict) === target) void finish(answer, true);
  };
  const microphoneEnabled = useMicrophonePolicy();
  const microphone = useMicrophone(word.lang, acceptInput, microphoneEnabled && settings.allow_microphone);
  const deleteLetter = () => {
    const parts = answerLetters(typed, word.lang, strict);
    setTyped(parts.slice(0, -1).join(''));
    setUsed(current => current.slice(0, -1));
  };
  const hint = () => {
    if (busy.current || saved || pendingAttempt.current || !settings.allow_hints || (settings.hint_limit > 0 && hints >= settings.hint_limit)) return;
    const nextHints = hints + 1;
    setHints(nextHints);
    progressRef.current({ hints: nextHints, mistakes }, 'letter_hint');
    const count = Math.min(letters.length, answerLetters(typed, word.lang, strict).length + 1);
    const next = letters.slice(0, count).join('');
    setTyped(next); setUsed([]); setMessage(`بداية الكلمة: ${next}`);
    if (normalizeAnswer(next, word.lang, strict) === target) void finish(next, true, mistakes, nextHints);
    if (!muted && settings.allow_audio) void speak(`بداية الكلمة ${next}`).catch(error => {
      if (active.current) setAudioError(error instanceof Error ? error.message : 'تعذّر تشغيل الصوت.');
    });
  };
  const checkExam = () => {
    const correct = normalizeAnswer(typed, word.lang, strict) === target;
    if (correct) { void finish(typed, true); return; }
    const nextMistakes = mistakes + 1;
    progressRef.current({ hints, mistakes: nextMistakes });
    setMistakes(nextMistakes); setTries(count => count + 1); setUsed([]);
    if (tries + 1 >= settings.exam_attempts) { void finish(typed, false, nextMistakes); }
    else { setTyped(''); setMessage(t.gentle); setWiggle(count => count + 1); input.current?.focus(); }
  };
  const choose = (option: Word) => {
    if (busy.current || saved || pendingAttempt.current) return;
    if (option.id === word.id) { setTyped(word.text); void finish(word.text, true); }
    else { progressRef.current({ hints, mistakes: mistakes + 1 }); setMistakes(count => count + 1); setMessage(t.gentle); setWiggle(count => count + 1); }
  };
  const disabled = saving || !!saved || !!pendingAttempt.current;
  const image = mediaUrl(word.image_path);
  return <section>
    <div className="play-prompt">
      {!(isPick && assignment.mode === 'pick_picture') && (image
        ? <img src={image} className="play-image" alt="صورة الكلمة" />
        : word.emoji ? <div className="play-emoji" aria-hidden="true">{word.emoji}</div> : null)}
      {settings.show_word_hint && word.hint && <p>{word.hint}</p>}
      <div className="play-controls">
        {settings.allow_audio && <button className="kid-button" disabled={muted} onClick={() => play()}>🔊 {t.listen}</button>}
        {settings.allow_audio && settings.allow_slow_audio && <button className="kid-button kid-quiet" disabled={muted} onClick={() => play(true)}>🐢 {t.slow}</button>}
        {settings.allow_audio && <button className="kid-button kid-quiet" disabled={muted} onClick={() => {
          progressRef.current(valuesRef.current, 'listen', !!saved);
          void speak(isPick ? 'اسمع الكلمة واختار الإجابة' : 'اسمع الكلمة واكتبها بالحروف').catch(error => {
            if (active.current) setAudioError(error instanceof Error ? error.message : 'تعذّر تشغيل الصوت.');
          });
        }}>🔊 التعليمات</button>}
      </div>
      {settings.allow_audio && audioError && <p role="status" className="gentle-message">{audioError}</p>}
      {!isPick && <label className="w-full flex flex-col items-center gap-2">
        اكتب الكلمة
        <input ref={input} className={`play-answer ${wiggle ? 'kid-wiggle' : ''}`} aria-label="إجابتك"
          dir={word.lang === 'ar' ? 'rtl' : 'ltr'} lang={word.lang} value={typed} onChange={event => acceptInput(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && assignment.mode === 'exam' && typed) checkExam(); }}
          disabled={disabled} maxLength={160} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
      </label>}
    </div>
    {isPick ? <div className="pick-grid">{options.map(option => <button className="kid-button kid-quiet pick-option"
      key={option.id} disabled={disabled} onClick={() => choose(option)}>
      {assignment.mode === 'pick_word' ? <span lang={option.lang} dir={option.lang === 'ar' ? 'rtl' : 'ltr'}>{option.text}</span>
        : mediaUrl(option.image_path) ? <img src={mediaUrl(option.image_path)} alt={option.hint || 'اختيار صورة'} /> : <span className="text-5xl">{option.emoji}</span>}
    </button>)}</div> : <LetterBoard word={word} style={assignment.input_style} letterMode={assignment.lesson.practice_settings?.letter_mode}
      customLetters={settings.custom_letters} strict={strict} used={used}
      disabled={disabled} onLetter={(letter, tile) => acceptInput(typed + letter, tile)} onDelete={deleteLetter} />}
    <div className="play-controls">
      {!isPick && settings.allow_hints && <button className="kid-button kid-quiet"
        disabled={disabled || (settings.hint_limit > 0 && hints >= settings.hint_limit)} onClick={hint}>💡 {t.hint}</button>}
      {!isPick && microphone.supported && <button className="kid-button kid-quiet" disabled={disabled}
        onClick={() => {
          if (microphone.listening) microphone.stop();
          else { progressRef.current(valuesRef.current, 'microphone'); microphone.start(); }
        }}>🎤 {microphone.listening ? 'وقّف الميكروفون' : 'جرّب تقولها'}</button>}
      {!isPick && settings.allow_microphone && !microphone.supported && <p className="text-base">الكتابة جاهزة، حتى لو الميكروفون مش متاح</p>}
      {!isPick && assignment.mode === 'exam' && <button className="kid-button" disabled={disabled || !typed} onClick={checkExam}>خلصت الكلمة</button>}
    </div>
    {message && <p role="status" className="gentle-message text-center">{message}</p>}
    {saving && <p role="status" className="text-center">بنحفظ شغلك…</p>}
    {saveError && <div role="alert" className="gentle-message"><p>{t.storageError}</p>
      <button className="kid-button" onClick={() => { const attempt = pendingAttempt.current; if (attempt) void finish(attempt.typed, attempt.correct, attempt.mistakes, attempt.hints); }}>جرّب تاني</button>
    </div>}
    {saved && <div className="play-prompt">
      <p className="play-answer" dir={word.lang === 'ar' ? 'rtl' : 'ltr'}>{word.text}</p>
      <button className="kid-button" onClick={() => {
        if (nextClicked.current) return;
        nextClicked.current = true;
        microphone.stop(); onNext(saved);
      }}>{t.next} ←</button>
    </div>}
  </section>;
}

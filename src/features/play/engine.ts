import type { SavedAttempt } from '../student/types';

export function normalizeAnswer(value: string, lang: 'ar' | 'en', strict = false): string {
  const text = value.trim().normalize('NFC');
  if (lang !== 'ar' || strict) return text.toLocaleLowerCase('en-US');
  return text.replace(/\u0640|[\u064b-\u065f]|\u0670|[\u06d6-\u06ed]/gu, '')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
}

export function answerLetters(value: string, lang: 'ar' | 'en', strict = false): string[] {
  // Keep each vocalized letter together so strict Arabic remains typeable.
  const text = lang === 'ar' && !strict ? value.replace(/\u0640|[\u064b-\u065f]|\u0670|[\u06d6-\u06ed]/gu, '') : value;
  return text.normalize('NFC').match(/[^\p{M}]\p{M}*/gu) ?? [];
}

export function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const bytes = crypto.getRandomValues(new Uint32Array(1));
    const j = bytes[0] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function makeTiles(text: string, lang: 'ar' | 'en', strict: boolean): string[] {
  const alphabet = lang === 'ar' ? 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي' : 'abcdefghijklmnopqrstuvwxyz';
  return shuffle([...answerLetters(text, lang, strict), ...shuffle([...alphabet]).slice(0, 3)]);
}

export function starsFor(attempts: { correct: boolean; mistakes: number; hints: number }[]): number {
  if (!attempts.length) return 0;
  const clean = attempts.filter(attempt => attempt.correct && attempt.mistakes === 0 && attempt.hints === 0).length;
  return clean === attempts.length ? 3 : clean / attempts.length > 0.6 ? 2 : 1;
}

export function practiceStreak(attempts: Pick<SavedAttempt, 'created_at'>[], now = new Date()): number {
  const dateKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  const days = new Set(attempts.map(attempt => dateKey(new Date(attempt.created_at))));
  const cursor = new Date(now);
  if (!days.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

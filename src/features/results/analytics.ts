import { normalizeAnswer } from '@/features/play/engine';
import type { LetterError, ResultAttempt, ResultStudent, ResultTotals, ResultWord, StudentResult, TrendPoint, WordResult } from './types';

const round = (number: number) => Math.round(number * 10) / 10;

export function calculateTotals(attempts: ResultAttempt[]): ResultTotals {
  const correct = attempts.reduce((count, attempt) => count + Number(attempt.correct), 0);
  const totalMs = attempts.reduce((total, attempt) => total + Math.max(0, attempt.ms), 0);
  return {
    attempts: attempts.length, correct, totalMs,
    mistakes: attempts.reduce((total, attempt) => total + attempt.mistakes, 0),
    hints: attempts.reduce((total, attempt) => total + attempt.hints, 0),
    accuracy: attempts.length ? round(correct / attempts.length * 100) : null,
    averageSeconds: attempts.length ? round(totalMs / attempts.length / 1000) : null,
  };
}

export function studentResults(students: ResultStudent[], attempts: ResultAttempt[]): StudentResult[] {
  const grouped = new Map<string, ResultAttempt[]>();
  for (const attempt of attempts) {
    const rows = grouped.get(attempt.student_id) ?? [];
    rows.push(attempt); grouped.set(attempt.student_id, rows);
  }
  return students.map(student => {
    const rows = grouped.get(student.id) ?? [];
    return {
      student, ...calculateTotals(rows), wordsPracticed: new Set(rows.map(row => row.word_id)).size,
      lastPractice: rows.length ? rows.reduce((latest, row) => Date.parse(row.created_at) > Date.parse(latest) ? row.created_at : latest, rows[0].created_at) : null,
    };
  });
}

export function wordResults(words: ResultWord[], attempts: ResultAttempt[]): WordResult[] {
  const grouped = new Map<string, ResultAttempt[]>();
  for (const attempt of attempts) {
    const rows = grouped.get(attempt.word_id) ?? [];
    rows.push(attempt); grouped.set(attempt.word_id, rows);
  }
  return words.map(word => {
    const rows = grouped.get(word.id) ?? [];
    return { word, ...calculateTotals(rows), participants: new Set(rows.map(row => row.student_id)).size };
  });
}

export function weakestWords(words: ResultWord[], attempts: ResultAttempt[]): WordResult[] {
  return wordResults(words, attempts).filter(word => word.attempts > 0)
    .sort((a, b) => a.accuracy! - b.accuracy! || b.attempts - a.attempts || a.word.text.localeCompare(b.word.text));
}

export function heatmap(attempts: ResultAttempt[]): Map<string, ResultTotals> {
  const grouped = new Map<string, ResultAttempt[]>();
  for (const attempt of attempts) {
    const key = `${attempt.student_id}:${attempt.word_id}`;
    const rows = grouped.get(key) ?? [];
    rows.push(attempt); grouped.set(key, rows);
  }
  return new Map([...grouped].map(([key, rows]) => [key, calculateTotals(rows)]));
}

export function attemptsByDay(attempts: ResultAttempt[], from: string, to: string): TrendPoint[] {
  const grouped = new Map<string, ResultAttempt[]>();
  for (const attempt of attempts) {
    const day = new Date(attempt.created_at).toISOString().slice(0, 10);
    const rows = grouped.get(day) ?? [];
    rows.push(attempt); grouped.set(day, rows);
  }
  const cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  const points: TrendPoint[] = [];
  // The backend accepts at most 366 days; bound this helper as well.
  while (cursor <= end && points.length < 366) {
    const date = cursor.toISOString().slice(0, 10);
    const rows = grouped.get(date) ?? [];
    points.push({ date, ...calculateTotals(rows), participants: new Set(rows.map(row => row.student_id)).size });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return points;
}

function differences(expectedText: string, actualText: string): { expected: string; actual: string }[] {
  const expected = [...expectedText];
  const actual = [...actualText];
  const distances = Array.from({ length: expected.length + 1 }, () => new Uint16Array(actual.length + 1));
  for (let row = 0; row <= expected.length; row++) distances[row][0] = row;
  for (let column = 0; column <= actual.length; column++) distances[0][column] = column;
  for (let row = 1; row <= expected.length; row++) for (let column = 1; column <= actual.length; column++) {
    distances[row][column] = Math.min(distances[row - 1][column] + 1, distances[row][column - 1] + 1,
      distances[row - 1][column - 1] + Number(expected[row - 1] !== actual[column - 1]));
  }
  let row = expected.length; let column = actual.length;
  const errors: { expected: string; actual: string }[] = [];
  while (row > 0 || column > 0) {
    if (row > 0 && column > 0 && distances[row][column] === distances[row - 1][column - 1] + Number(expected[row - 1] !== actual[column - 1])) {
      if (expected[row - 1] !== actual[column - 1]) errors.push({ expected: expected[row - 1], actual: actual[column - 1] });
      row--; column--;
    } else if (row > 0 && distances[row][column] === distances[row - 1][column] + 1) {
      errors.push({ expected: expected[row - 1], actual: '' }); row--;
    } else { errors.push({ expected: '', actual: actual[column - 1] }); column--; }
  }
  return errors;
}

export function commonLetterErrors(words: ResultWord[], attempts: ResultAttempt[], strictArabic = false): LetterError[] {
  const wordMap = new Map(words.map(word => [word.id, word]));
  const counts = new Map<string, LetterError>();
  for (const attempt of attempts) {
    const word = wordMap.get(attempt.word_id);
    if (!word || attempt.correct) continue;
    const expected = normalizeAnswer(word.text, word.lang, strictArabic);
    const actual = normalizeAnswer(attempt.typed, word.lang, strictArabic);
    for (const error of differences(expected, actual)) {
      const key = JSON.stringify([error.expected, error.actual]);
      const current = counts.get(key);
      if (current) current.count++;
      else counts.set(key, { ...error, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.expected.localeCompare(b.expected));
}

export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} ثانية`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes} دقيقة و${seconds % 60} ثانية` : `${Math.floor(minutes / 60)} ساعة و${minutes % 60} دقيقة`;
}

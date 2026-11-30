import { describe, expect, it } from 'vitest';
import { attemptsByDay, calculateTotals, commonLetterErrors, heatmap, studentResults, weakestWords } from './analytics';
import { createCsv, csvCell } from './csv';
import { validateRange } from './api';
import type { ResultAttempt, ResultStudent, ResultWord } from './types';

const students: ResultStudent[] = [
  { id: 's1', display_name: 'نور', avatar: 'cat', archived: false },
  { id: 's2', display_name: 'آدم', avatar: 'owl', archived: false },
  { id: 's3', display_name: 'مريم', avatar: 'fox', archived: false },
];
const words: ResultWord[] = [
  { id: 'w1', text: 'cat', lang: 'en', lesson_id: 'l1' },
  { id: 'w2', text: 'book', lang: 'en', lesson_id: 'l1' },
  { id: 'w3', text: 'أسد', lang: 'ar', lesson_id: 'l2' },
];
const base: ResultAttempt = { id: 1, student_id: 's1', word_id: 'w1', assignment_id: 'a1', mode: 'exam', typed: 'cat', correct: true, mistakes: 0, hints: 0, ms: 1000, created_at: '2026-11-29T10:00:00Z' };
const attempts: ResultAttempt[] = [base,
  { ...base, id: 2, typed: 'bat', correct: false, mistakes: 2, ms: 3000 },
  { ...base, id: 3, student_id: 's2', word_id: 'w2', typed: 'bok', correct: false, mistakes: 1, hints: 1, ms: 5000, created_at: '2026-11-30T10:00:00Z' },
  { ...base, id: 4, student_id: 's2', word_id: 'w3', typed: 'اسد', correct: true, ms: 3000, created_at: '2026-11-30T11:00:00Z' },
];

describe('seeded teacher analytics parity', () => {
  it('matches exact counts and sums from raw attempt rows', () => {
    expect(calculateTotals(attempts)).toEqual({ attempts: 4, correct: 2, totalMs: 12000, mistakes: 3, hints: 1, accuracy: 50, averageSeconds: 3 });
    expect(studentResults(students, attempts).map(row => [row.student.id, row.attempts, row.correct, row.wordsPracticed]))
      .toEqual([['s1', 2, 1, 1], ['s2', 2, 1, 2], ['s3', 0, 0, 0]]);
    expect(new Set(attempts.map(attempt => attempt.student_id)).size).toBe(2);
  });
  it('keeps untouched cells empty instead of treating them as incorrect', () => {
    const cells = heatmap(attempts);
    expect(cells.get('s1:w1')?.accuracy).toBe(50);
    expect(cells.has('s3:w1')).toBe(false);
    expect(calculateTotals([]).accuracy).toBeNull();
  });
  it('orders weak words from actual attempted accuracy, excluding untouched words', () => {
    expect(weakestWords([...words, { ...words[0], id: 'unused' }], attempts).map(row => [row.word.id, row.accuracy]))
      .toEqual([['w2', 0], ['w1', 50], ['w3', 100]]);
  });
  it('fills zero-activity UTC days and conserves daily attempt totals', () => {
    const trend = attemptsByDay(attempts, '2026-11-28', '2026-11-30');
    expect(trend.map(point => point.attempts)).toEqual([0, 2, 2]);
    expect(trend.reduce((sum, point) => sum + point.attempts, 0)).toBe(attempts.length);
    expect(trend[2].participants).toBe(1);
  });
  it('keeps UTC day boundaries and latest activity correct when timestamps include offsets', () => {
    const rows = [{ ...base, created_at: '2026-12-01T01:30:00+02:00' }, { ...base, id: 2, created_at: '2026-11-30T23:45:00Z' }];
    expect(attemptsByDay(rows, '2026-11-30', '2026-12-01').map(point => point.attempts)).toEqual([2, 0]);
    expect(studentResults(students, rows)[0].lastPractice).toBe('2026-11-30T23:45:00Z');
  });
  it('aligns insertions/deletions so later letters are not reported as substitutions', () => {
    expect(commonLetterErrors(words, attempts)).toEqual(expect.arrayContaining([
      { expected: 'c', actual: 'b', count: 1 }, { expected: 'o', actual: '', count: 1 },
    ]));
    expect(commonLetterErrors(words, attempts)).toHaveLength(2);
    expect(commonLetterErrors(words, [{ ...base, correct: false, typed: 'caat' }]))
      .toEqual([{ expected: '', actual: 'a', count: 1 }]);
  });
});

describe('CSV safety and date bounds', () => {
  it.each(['=HYPERLINK("x")', '+SUM(A1)', '-1+2', '@formula', '  =evil', '\tvalue', '\rvalue'])('neutralizes spreadsheet content %j', value => {
    expect(csvCell(value)).toMatch(/^"'/);
  });
  it('escapes quotes and preserves Arabic/commas/newlines with a UTF-8 BOM', () => {
    expect(createCsv([['الاسم', 'الإجابة'], ['نور, أحمد', 'a"b\nc']]))
      .toBe('\uFEFF"الاسم","الإجابة"\r\n"نور, أحمد","a""b\nc"');
  });
  it('rejects reversed and oversized ranges and accepts a 366-day inclusive range', () => {
    expect(validateRange('2026-11-30', '2026-11-01')).toBeTruthy();
    expect(validateRange('2025-01-01', '2026-01-02')).toBeTruthy();
    expect(validateRange('2025-01-01', '2026-01-01')).toBeNull();
    expect(validateRange('2026-02-31', '2026-03-05')).toBeTruthy();
    expect(validateRange('not-a-date', '2026-11-30')).toBeTruthy();
  });
});

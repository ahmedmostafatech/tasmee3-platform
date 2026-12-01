import { describe, expect, it } from 'vitest';
import { createParentReport, type ParentReportInput } from './parentReportText';
import type { ResultAttempt } from './types';

const attempt: ResultAttempt = {
  id: 1, student_id: 'student-1', word_id: 'word-1', assignment_id: 'assignment-1',
  mode: 'guided', typed: 'cat', correct: true, mistakes: 0, hints: 0, ms: 2_000,
  created_at: '2026-11-29T10:00:00Z',
};
const input: ParentReportInput = {
  student: { id: 'student-1', display_name: 'نور' }, className: 'الفصل الأول',
  words: [{ id: 'word-1', text: 'cat', lang: 'en', lesson_id: 'lesson-1' },
    { id: 'word-2', text: 'كتاب', lang: 'ar', lesson_id: 'lesson-1' }],
  attempts: [], range: { from: '2026-11-29', to: '2026-11-30' },
};

describe('concise parent report', () => {
  it('summarizes only the selected student and applied inclusive UTC date range', () => {
    const report = createParentReport({ ...input, attempts: [attempt,
      { ...attempt, id: 2, word_id: 'word-2', correct: false, mistakes: 1, ms: 4_000, created_at: '2026-11-30T23:59:59Z' },
      { ...attempt, id: 3, student_id: 'other-student', typed: 'PRIVATE ANSWER', ms: 99_000 },
      { ...attempt, id: 4, created_at: '2026-11-28T23:59:59Z' },
      { ...attempt, id: 5, created_at: '2026-12-01T00:00:00Z' },
    ] });
    expect(report).toContain('الطالب: نور');
    expect(report).toContain('الفصل: الفصل الأول');
    expect(report).toContain('الفترة: من 2026-11-29 إلى 2026-11-30 (UTC)');
    expect(report).toContain('التدريب: 2 كلمة، 2 محاولة.');
    expect(report).toContain('الإجابات الصحيحة: 1 من 2 (الدقة: 50%).');
    expect(report).toContain('وقت التدريب: 6 ثانية.');
    expect(report).toContain('كلمات تحتاج مراجعة حسب آخر محاولة: كتاب.');
    expect(report).not.toContain('PRIVATE ANSWER');
    expect(report).not.toContain('student-1');
    expect(report).not.toContain('assignment-1');
  });

  it('uses latest attempts regardless of input order and includes guided mistakes and hints', () => {
    const report = createParentReport({ ...input, attempts: [
      { ...attempt, id: 3, created_at: '2026-11-30T10:00:00Z' },
      { ...attempt, id: 2, word_id: 'word-2', mistakes: 1 },
      { ...attempt, correct: false },
    ] });
    expect(report).toContain('كلمات تحتاج مراجعة حسب آخر محاولة: كتاب.');
    expect(report).not.toContain('حسب آخر محاولة: cat');
    expect(createParentReport({ ...input, attempts: [{ ...attempt, hints: 1 }] }))
      .toContain('حسب آخر محاولة: cat.');
  });

  it('breaks timestamp ties by numeric attempt id for the latest state', () => {
    const report = createParentReport({ ...input, attempts: [
      { ...attempt, id: '10', correct: true }, { ...attempt, id: '9', correct: false },
    ] });
    expect(report).toContain('آخر محاولة لكل كلمة كانت صحيحة دون أخطاء أو تلميحات.');
    expect(report).not.toContain('كلمات تحتاج مراجعة');
  });

  it('bounds the word list and suggests a short encouraging home practice', () => {
    const report = createParentReport({ ...input,
      words: Array.from({ length: 7 }, (_, index) => ({ ...input.words[0], id: `word-${index}`, text: `word${index}` })),
      attempts: Array.from({ length: 7 }, (_, index) => ({ ...attempt, id: index, word_id: `word-${index}`, correct: false })),
    });
    expect(report).toContain('word0، word1، word2، word3، word4 (+2 كلمات أخرى)');
    expect(report).not.toContain('word5');
    expect(report).toContain('5 دقائق');
    expect(report).toContain('التشجيع');
  });

  it('reports no activity without inventing percentages or mastery', () => {
    const report = createParentReport(input);
    expect(report).toContain('لا توجد محاولات مسجلة للطالب خلال هذه الفترة.');
    expect(report).not.toContain('0%');
    expect(report).not.toContain('أحسنت');
  });

  it('clearly labels truncated details, including when this student has no visible rows', () => {
    const report = createParentReport({ ...input, truncated: true });
    expect(report).toContain('قد لا يشمل كل نشاط الطالب خلال الفترة');
    expect(report).toContain('لا توجد محاولات لهذا الطالب ضمن البيانات المعروضة');
    expect(report).not.toContain('لا توجد محاولات مسجلة للطالب خلال هذه الفترة');
  });

  it('does not claim mastery when the difficult word details are unavailable', () => {
    const report = createParentReport({ ...input, words: [], attempts: [{ ...attempt, correct: false }] });
    expect(report).toContain('تفاصيل الكلمات غير متاحة');
    expect(report).not.toContain('أحسنت');
  });
});

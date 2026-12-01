import { describe, expect, it } from 'vitest';
import { isProgressStale, latestProgressByStudent, type LiveProgressRow } from './progress';

const progress: LiveProgressRow = {
  student_id: 'student', assignment_id: 'assignment', session_id: 'session', word_id: 'word',
  word_index: 0, total_words: 3, completed_words: 0, status: 'answering', hints_used: 0,
  help_counts: { letter_hint: 0, listen: 0, slow_listen: 0, microphone: 0 },
  mistakes: 0, updated_at: '2026-12-01T12:00:00Z', word_text: 'cat',
};

describe('classroom progress', () => {
  it('selects the latest session per student only for the selected assignment', () => {
    const latest = { ...progress, session_id: 'second-tab', word_index: 1, updated_at: '2026-12-01T12:00:15Z' };
    const differentAssignment = { ...progress, assignment_id: 'other', updated_at: '2026-12-01T12:00:30Z' };
    const rows = latestProgressByStudent([latest, progress, differentAssignment], 'assignment');
    expect(rows.size).toBe(1);
    expect(rows.get('student')).toEqual(latest);
  });

  it('marks lost heartbeats as stale without relabeling completed or left sessions', () => {
    const now = Date.parse('2026-12-01T12:01:00Z');
    expect(isProgressStale(progress, now)).toBe(true);
    expect(isProgressStale({ ...progress, updated_at: '2026-12-01T12:00:45Z' }, now)).toBe(false);
    expect(isProgressStale({ ...progress, status: 'completed' }, now)).toBe(false);
    expect(isProgressStale({ ...progress, status: 'left' }, now)).toBe(false);
    expect(isProgressStale({ ...progress, updated_at: 'invalid' }, now)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { difficultWordsFor, withSavedAttempt } from './difficultWords';
import type { Assignment, SavedAttempt, StudentDashboard } from '../student/types';

const assignment: Assignment = {
  id: 'lesson-a', mode: 'guided', input_style: 'keyboard', lesson: { title: 'Animals', words: [
    { id: 'cat', text: 'cat', lang: 'en', hint: '', emoji: '', image_path: null, audio_path: null, pos: 0 },
    { id: 'dog', text: 'dog', lang: 'en', hint: '', emoji: '', image_path: null, audio_path: null, pos: 1 },
    { id: 'old', text: 'old', lang: 'en', hint: '', emoji: '', image_path: null, audio_path: null, pos: 2, archived: true },
  ] },
};
const base: SavedAttempt = { assignment_id: assignment.id, word_id: 'cat', correct: false, mistakes: 1, hints: 0, created_at: '2026-01-01T10:00:00Z' };
const dashboard = (attempts: SavedAttempt[] = []): StudentDashboard => ({
  student: { id: 'student', auth_user_id: 'user', class_id: 'class', display_name: 'نور', avatar: 'owl' },
  assignments: [assignment], attempts, dueWordIds: [], strictArabic: false,
});

describe('difficult word selection', () => {
  it('uses the newest result even when cache attempts are unordered and excludes mastered words', () => {
    const data = dashboard([base, { ...base, correct: true, mistakes: 0, created_at: '2026-01-02T10:00:00Z' }]);
    expect(difficultWordsFor(assignment, data)).toEqual([]);
  });

  it('includes correct answers with mistakes or hints, keeps lesson order and avoids duplicates', () => {
    const data = dashboard([{ ...base, word_id: 'dog', correct: true, hints: 1, mistakes: 0 }, base, base]);
    expect(difficultWordsFor(assignment, data).map(word => word.id)).toEqual(['cat', 'dog']);
  });

  it('isolates assignments, ignores removed and archived words, and handles no history', () => {
    const data = dashboard([base, { ...base, assignment_id: 'another', word_id: 'dog' },
      { ...base, word_id: 'missing' }, { ...base, word_id: 'old' }]);
    expect(difficultWordsFor(assignment, data).map(word => word.id)).toEqual(['cat']);
    expect(difficultWordsFor(assignment, dashboard())).toEqual([]);
  });

  it('prefers full-history server selection to capped cached attempts', () => {
    const data = { ...dashboard([base]), difficultWords: [{ assignment_id: assignment.id, word_id: 'dog' }] };
    expect(difficultWordsFor(assignment, data).map(word => word.id)).toEqual(['dog']);
    expect(difficultWordsFor(assignment, { ...data, difficultWords: [] })).toEqual([]);
  });

  it('updates pending review requests optimistically only for clean answers', () => {
    const data = { ...dashboard([base]), reviewRequests: [{ assignment_id: assignment.id, word_ids: ['cat'], requested_at: base.created_at }] };
    const hinted = withSavedAttempt(data, { ...base, correct: true, mistakes: 0, hints: 1 });
    expect(hinted.reviewRequests).toHaveLength(1);
    expect(difficultWordsFor(assignment, hinted)).toHaveLength(1);
    const clean = withSavedAttempt(hinted, { ...base, correct: true, mistakes: 0 });
    expect(clean.reviewRequests).toEqual([]);
    expect(difficultWordsFor(assignment, clean)).toEqual([]);
    expect(data.attempts).toHaveLength(1);
  });
});

import type { Assignment, SavedAttempt, StudentDashboard, Word } from '../student/types';

export function needsWordPractice(attempt: Pick<SavedAttempt, 'correct' | 'mistakes' | 'hints'>): boolean {
  return !attempt.correct || attempt.mistakes > 0 || attempt.hints > 0;
}

export function difficultWordKeys(dashboard: Pick<StudentDashboard, 'attempts' | 'difficultWords'>) {
  if (dashboard.difficultWords) return dashboard.difficultWords;
  const latest = new Map<string, SavedAttempt>();
  for (const attempt of dashboard.attempts ?? []) {
    const key = `${attempt.assignment_id}:${attempt.word_id}`;
    const previous = latest.get(key);
    if (!previous || attempt.created_at > previous.created_at) latest.set(key, attempt);
  }
  return [...latest.values()].filter(needsWordPractice)
    .map(({ assignment_id, word_id }) => ({ assignment_id, word_id }));
}

export function difficultWordsFor(assignment: Assignment, dashboard: Pick<StudentDashboard, 'attempts' | 'difficultWords'>): Word[] {
  const ids = new Set(difficultWordKeys(dashboard)
    .filter(item => item.assignment_id === assignment.id).map(item => item.word_id));
  return assignment.lesson.words.filter(word => !word.archived && ids.has(word.id));
}

export function withSavedAttempt(dashboard: StudentDashboard, attempt: SavedAttempt): StudentDashboard {
  const remaining = difficultWordKeys(dashboard).filter(item =>
    item.assignment_id !== attempt.assignment_id || item.word_id !== attempt.word_id);
  if (needsWordPractice(attempt)) remaining.push({ assignment_id: attempt.assignment_id, word_id: attempt.word_id });
  return {
    ...dashboard,
    attempts: [attempt, ...dashboard.attempts],
    difficultWords: remaining,
    reviewRequests: needsWordPractice(attempt) ? dashboard.reviewRequests : dashboard.reviewRequests
      ?.map(request => request.assignment_id === attempt.assignment_id
        ? { ...request, word_ids: request.word_ids.filter(id => id !== attempt.word_id) } : request)
      .filter(request => request.word_ids.length > 0),
  };
}

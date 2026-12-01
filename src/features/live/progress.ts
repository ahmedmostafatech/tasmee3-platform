export interface HelpCounts {
  letter_hint: number;
  listen: number;
  slow_listen: number;
  microphone: number;
}

export interface StudentProgressSnapshot {
  wordId: string;
  wordIndex: number;
  totalWords: number;
  completedWords: number;
  status: 'answering' | 'word_complete' | 'completed' | 'left';
  hintsUsed: number;
  helpCounts: HelpCounts;
  mistakes: number;
}

export interface LiveProgressRow {
  student_id: string;
  assignment_id: string;
  session_id: string;
  word_id: string;
  word_index: number;
  total_words: number;
  completed_words: number;
  status: StudentProgressSnapshot['status'];
  hints_used: number;
  help_counts: HelpCounts;
  mistakes: number;
  updated_at: string;
  word_text: string | null;
}

export interface LiveStudent {
  id: string;
  display_name: string;
  avatar: string;
}

export interface LiveAssignment {
  id: string;
  title: string;
  total_words: number;
}

export interface ClassroomLiveSnapshot {
  students: LiveStudent[];
  assignments: LiveAssignment[];
  progress: LiveProgressRow[];
}

export function latestProgressByStudent(
  rows: LiveProgressRow[],
  assignmentId: string,
): Map<string, LiveProgressRow> {
  const latest = new Map<string, LiveProgressRow>();
  for (const row of rows) {
    if (row.assignment_id !== assignmentId) continue;
    const previous = latest.get(row.student_id);
    if (!previous || Date.parse(row.updated_at) > Date.parse(previous.updated_at)) {
      latest.set(row.student_id, row);
    }
  }
  return latest;
}

export function isProgressStale(row: LiveProgressRow, now = Date.now()): boolean {
  if (row.status === 'completed' || row.status === 'left') return false;
  const updated = Date.parse(row.updated_at);
  return !Number.isFinite(updated) || now - updated > 45_000;
}

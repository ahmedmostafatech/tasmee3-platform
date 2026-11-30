export interface ResultStudent {
  id: string;
  display_name: string;
  avatar: string;
  archived: boolean;
}

export interface ResultWord {
  id: string;
  text: string;
  lang: 'ar' | 'en';
  lesson_id: string;
}

export interface ResultAttempt {
  id: string | number;
  student_id: string;
  word_id: string;
  assignment_id: string;
  mode: string;
  typed: string;
  correct: boolean;
  mistakes: number;
  hints: number;
  ms: number;
  created_at: string;
}

export interface ResultsSummary {
  attempts: number;
  participants: number;
  correct: number;
  total_ms: number;
}

export interface ClassResults {
  class: { id: string; name: string; strict_arabic?: boolean };
  students: ResultStudent[];
  words: ResultWord[];
  attempts: ResultAttempt[];
  total_attempts: number;
  truncated: boolean;
  summary: ResultsSummary;
}

export interface ResultTotals {
  attempts: number;
  correct: number;
  mistakes: number;
  hints: number;
  totalMs: number;
  accuracy: number | null;
  averageSeconds: number | null;
}

export interface StudentResult extends ResultTotals {
  student: ResultStudent;
  wordsPracticed: number;
  lastPractice: string | null;
}

export interface WordResult extends ResultTotals {
  word: ResultWord;
  participants: number;
}

export interface TrendPoint extends ResultTotals {
  date: string;
  participants: number;
}

export interface LetterError {
  expected: string;
  actual: string;
  count: number;
}

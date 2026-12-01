import type { PracticeSettings } from '@/features/practice/settings';

export type PlayMode = 'guided' | 'exam' | 'pick_word' | 'pick_picture';
export interface Student {
  id: string;
  auth_user_id: string;
  class_id: string;
  display_name: string;
  avatar: string;
}
export interface Word {
  id: string;
  text: string;
  lang: 'ar' | 'en';
  hint: string;
  emoji: string;
  image_path: string | null;
  audio_path: string | null;
  pos: number;
  archived?: boolean;
}
export interface Assignment {
  id: string;
  mode: PlayMode;
  input_style: 'tiles' | 'keyboard';
  lesson: { title: string; words: Word[]; practice_settings?: Partial<PracticeSettings> };
}
export interface Attempt {
  id: string;
  createdAt?: string;
  userId: string;
  wordId: string;
  assignmentId: string;
  mode: PlayMode;
  typed: string;
  correct: boolean;
  mistakes: number;
  hints: number;
  ms: number;
}
export interface SavedAttempt {
  assignment_id: string;
  word_id: string;
  correct: boolean;
  mistakes: number;
  hints: number;
  created_at: string;
}
export interface StudentDashboard {
  student: Student;
  assignments: Assignment[];
  attempts: SavedAttempt[];
  dueWordIds: string[];
  strictArabic: boolean;
  difficultWords?: { assignment_id: string; word_id: string }[];
  reviewRequests?: { assignment_id: string; word_ids: string[]; requested_at: string }[];
}

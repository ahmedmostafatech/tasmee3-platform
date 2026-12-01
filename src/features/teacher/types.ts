import type { PracticeSettings } from '@/features/practice/settings';

export interface ClassItem {
  id: string;
  owner_id: string;
  name: string;
  code: string;
  join_open: boolean;
  roster_visible: boolean;
  strict_arabic: boolean;
  archived: boolean;
  created_at: string;
}

export interface StudentItem {
  id: string;
  class_id: string;
  auth_user_id: string | null;
  display_name: string;
  avatar: string;
  failed_attempts: number;
  locked_until: string | null;
  archived: boolean;
  created_at: string;
}

export interface WordItem {
  id?: string;
  lesson_id?: string;
  text: string;
  lang: 'ar' | 'en';
  hint: string;
  emoji: string;
  image_path?: string | null;
  audio_path?: string | null;
  pos: number;
}

export interface LessonItem {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  practice_settings?: Partial<PracticeSettings>;
  is_template: boolean;
  template_published: boolean;
  created_at: string;
  words?: WordItem[];
}

export interface AssignmentItem {
  id: string;
  class_id: string;
  lesson_id: string;
  mode: 'guided' | 'exam' | 'pick_word' | 'pick_picture';
  input_style: 'tiles' | 'keyboard';
  active: boolean;
  due_at: string | null;
  created_by: string;
  created_at: string;
  lesson?: LessonItem;
  class?: ClassItem;
}

export type AdminSection = 'overview' | 'teachers' | 'classes' | 'students' | 'content' | 'words' | 'audit' | 'settings' | 'health';
export interface PageResult<T> { items: T[]; total: number }
export interface AdminTeacher {
  id: string; display_name: string; status: 'active' | 'pending' | 'suspended'; created_at: string;
  last_seen_at?: string | null; email?: string; class_count?: number; last_activity?: string | null;
}
export interface AdminClass {
  id: string; name: string; owner_id: string; owner_name?: string; code: string; archived: boolean;
  student_count?: number; assignment_count?: number; attempts_7d?: number; created_at: string;
}
export interface AdminStudent {
  id: string; auth_user_id: string | null; display_name: string; avatar: string; class_id: string;
  class_name?: string; archived: boolean; failed_attempts: number; locked_until: string | null; created_at: string;
  attempt_count?: number; last_activity?: string | null;
}
export interface TemplateWord { text: string; lang: 'ar' | 'en'; hint: string; emoji: string; pos: number }
export interface AdminTemplate {
  id: string; title: string; description: string; template_published: boolean; created_at: string;
  words?: TemplateWord[]; word_count?: number;
}
export interface AdminWord {
  id: string; text: string; lang: 'ar' | 'en'; emoji: string; hint: string; lesson_id: string;
  lesson_title?: string; owner_name?: string;
}
export interface AuditEvent {
  id: number; actor_id: string | null; actor_role: string; action: string; target_type: string;
  target_id: string; meta: Record<string, unknown>; at: string;
}
export interface FeatureFlag { key: string; enabled: boolean; meta: Record<string, unknown> }
export interface AdminOverview {
  kpis: { teachers: number; classes: number; students: number; attempts_today: number; attempts_7d: number;
    dau: number; wau: number; lockouts: number; failed_logins_7d: number };
  activity: { day: string; attempts: number }[];
  top_classes: { id: string; name: string; attempts: number }[];
}
export interface AdminHealth {
  database_bytes: number; counts: Record<string, number>; recent_errors: AuditEvent[]; logs_available: boolean;
}

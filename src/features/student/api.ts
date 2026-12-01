import { supabase } from '@/lib/supabase';
import { env } from '@/lib/env';
import type { Attempt, StudentDashboard, Assignment, SavedAttempt } from './types';
import { cacheDashboard, readDashboard } from './storage';
export { mediaUrl } from '@/features/practice/media';

export const avatarEmoji: Record<string, string> = {
  bear: '🐻', cat: '🐱', fox: '🦊', lion: '🦁', panda: '🐼', rabbit: '🐰', koala: '🐨', owl: '🦉',
};
export const avatarLabel: Record<string, string> = {
  bear: 'الدب', cat: 'القطة', fox: 'الثعلب', lion: 'الأسد', panda: 'الباندا', rabbit: 'الأرنب', koala: 'الكوالا', owl: 'البومة',
};
export interface RosterStudent { id: string; name: string; avatar: string }

async function loadDifficultWords(): Promise<NonNullable<StudentDashboard['difficultWords']>> {
  if (!supabase) throw new Error('Not configured');
  const words: NonNullable<StudentDashboard['difficultWords']> = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.rpc('student_difficult_words')
      .order('assignment_id').order('word_id').range(offset, offset + pageSize - 1);
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('Difficult word results unavailable');
    words.push(...data);
    if (data.length < pageSize) return words;
  }
}

export async function studentAuth<T>(classCode: string, credentials?: { studentId: string; secret: string }): Promise<T> {
  const url = `${env.VITE_SUPABASE_URL}/functions/v1/student-auth`;
  const response = await fetch(credentials ? url : `${url}?classCode=${encodeURIComponent(classCode)}`, {
    method: credentials ? 'POST' : 'GET',
    headers: { apikey: env.VITE_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    ...(credentials ? { body: JSON.stringify({ classCode, ...credentials }) } : {}),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(response.status === 429 ? 'استنى شوية وحاول تاني.'
    : response.status === 401 || response.status === 400 ? 'رقم الدخول مش صحيح أو الدخول مش متاح. راجع المدرّس لو المشكلة استمرت.'
    : 'مش قادرين نتصل بخدمة الدخول. حاول تاني بعد شوية.');
  return response.json() as Promise<T>;
}

export async function getDashboard(userId: string): Promise<StudentDashboard> {
  if (!supabase) throw new Error('Not configured');
  try {
    const { data: student, error } = await supabase.from('students')
      .select('id,auth_user_id,class_id,display_name,avatar').eq('auth_user_id', userId).eq('archived', false).single();
    if (error) throw error;
    const [assignments, attempts, mastery, settings, difficultWords, reviewRequests] = await Promise.all([
      supabase.from('assignments').select('id,mode,input_style,lesson:lessons(title,practice_settings,words(id,text,lang,hint,emoji,image_path,audio_path,pos,archived))')
        .eq('class_id', student.class_id).eq('active', true).order('created_at'),
      supabase.from('attempts').select('assignment_id,word_id,correct,mistakes,hints,created_at')
        .eq('student_id', student.id).order('created_at', { ascending: false }).limit(2000),
      supabase.from('mastery').select('word_id').eq('student_id', student.id).lte('next_due', new Date().toISOString()),
      supabase.rpc('student_settings'),
      loadDifficultWords(),
      supabase.from('difficult_word_reviews').select('assignment_id,word_ids,requested_at').eq('student_id', student.id),
    ]);
    for (const result of [assignments, attempts, mastery, settings, reviewRequests]) if (result.error) throw result.error;
    if (!settings.data?.length) throw new Error('Student unavailable');
    const dashboard: StudentDashboard = {
      student,
      assignments: (assignments.data as unknown as Assignment[]).filter(item => item.lesson).map(item => ({
        ...item, lesson: { ...item.lesson, words: item.lesson.words.filter(word => !word.archived).sort((a, b) => a.pos - b.pos) },
      })),
      attempts: attempts.data as SavedAttempt[],
      dueWordIds: (mastery.data ?? []).map(item => item.word_id),
      strictArabic: settings.data[0].strict_arabic,
      difficultWords,
      reviewRequests: reviewRequests.data ?? [],
    };
    await cacheDashboard(userId, dashboard).catch(() => undefined);
    return dashboard;
  } catch (error) {
    if (!navigator.onLine) {
      const cached = await readDashboard(userId);
      if (cached) return cached;
    }
    throw error;
  }
}

export async function sendAttempt(attempt: Attempt): Promise<void> {
  if (!supabase) throw new Error('Not configured');
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user.id !== attempt.userId) throw new Error('Session changed');
  const { error } = await supabase.rpc('submit_attempt', {
    p_word_id: attempt.wordId, p_assignment_id: attempt.assignmentId, p_mode: attempt.mode,
    p_typed: attempt.typed, p_correct: attempt.correct, p_mistakes: attempt.mistakes,
    p_hints: attempt.hints, p_ms: attempt.ms, p_client_attempt_id: attempt.id,
  });
  if (error) throw error;
}

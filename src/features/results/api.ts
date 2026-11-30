import { supabase } from '@/lib/supabase';
import type { ClassResults } from './types';

export const MAX_DETAIL_ATTEMPTS = 20000;

export function validateRange(from: string, to: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return 'اختار تاريخ البداية والنهاية';
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'اختار تاريخ البداية والنهاية';
  if (new Date(start).toISOString().slice(0, 10) !== from || new Date(end).toISOString().slice(0, 10) !== to) return 'التاريخ غير صحيح';
  if (end < start) return 'تاريخ النهاية لازم يكون بعد البداية';
  if ((end - start) / 86400000 >= 366) return 'اختار فترة لا تزيد عن 366 يوم';
  return null;
}

export async function loadClassResults(classId: string, from: string, to: string): Promise<ClassResults> {
  if (!supabase) throw new Error('المنصة غير متصلة');
  const rangeError = validateRange(from, to);
  if (rangeError) throw new Error(rangeError);
  const end = new Date(`${to}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  // Freeze the read horizon so newly received attempts cannot shift offset pages.
  const now = new Date();
  const cutoff = end > now && new Date(`${from}T00:00:00Z`) <= now ? now : end;
  let result: ClassResults | undefined;
  let offset = 0;
  while (offset < MAX_DETAIL_ATTEMPTS) {
    const { data, error } = await supabase.rpc('teacher_results', {
      p_class_id: classId, p_from: `${from}T00:00:00Z`, p_to: cutoff.toISOString(),
      p_limit: 1000, p_offset: offset,
    });
    if (error) throw new Error('تعذر تحميل النتائج. تأكد من اتصالك وصلاحية الوصول للفصل، ثم جرّب تاني');
    const page = data as ClassResults;
    if (!page || !Array.isArray(page.attempts)) throw new Error('استجابة النتائج غير مكتملة. جرّب تاني');
    result = result ? { ...page, attempts: [...result.attempts, ...page.attempts] } : page;
    offset += page.attempts.length;
    if (!page.attempts.length || offset >= page.total_attempts) break;
  }
  if (!result) throw new Error('تعذر تحميل النتائج');
  return { ...result, truncated: result.attempts.length < result.total_attempts };
}

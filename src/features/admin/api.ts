import { supabase } from '@/lib/supabase';
import type { AdminSection } from './types';

export class AdminRequestError extends Error {
  constructor(message: string, public readonly forbidden = false) { super(message); }
}

export async function adminRead<T>(section: AdminSection, query = '', offset = 0, filters: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new AdminRequestError('خدمة البيانات غير مهيأة');
  const { data, error } = await supabase.rpc('admin_read', {
    p_section: section, p_query: query, p_limit: 25, p_offset: offset, p_filters: filters,
  });
  if (error) throw new AdminRequestError(error.code === '42501'
    ? 'تحتاج صلاحية مسؤول نشط وتحقق بخطوتين لعرض هذه البيانات'
    : 'تعذّر تحميل البيانات. تحقق من تطبيق ترحيل المرحلة الرابعة والاتصال ثم أعد المحاولة.', error.code === '42501');
  return data as T;
}

export async function adminMutate(action: string, targetId: string | null, payload: Record<string, unknown> = {}, confirmation: string | null = null): Promise<void> {
  if (!supabase) throw new AdminRequestError('خدمة البيانات غير مهيأة');
  const { error } = await supabase.rpc('admin_mutate', {
    p_action: action, p_target_id: targetId, p_payload: payload, p_confirmation: confirmation,
  });
  if (error) throw new AdminRequestError(error.code === '42501' ? 'لم تسمح الصلاحيات بتنفيذ العملية. أعد التحقق بخطوتين.'
    : error.code === '22023' ? 'راجع البيانات ونص التأكيد ثم حاول مرة أخرى.' : 'لم تتم العملية. راجع الاتصال والإعدادات ثم أعد المحاولة.');
}

export async function adminEdge(name: 'admin-user-manage' | 'admin-teacher-invite', body: Record<string, unknown>): Promise<void> {
  if (!supabase) throw new AdminRequestError('خدمة البيانات غير مهيأة');
  const { error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let message = 'تعذّر تنفيذ العملية. تحقق من الاتصال وحاول تاني.';
    if (error.context instanceof Response) {
      const status = error.context.status;
      message = status === 401 ? 'جلسة الدخول انتهت. سجّل الدخول تاني.'
        : status === 403 ? 'أكد تسجيل الدخول بخطوتين ثم حاول تاني.'
        : status === 400 && name === 'admin-teacher-invite' ? 'راجع البيانات. ممكن الإيميل يكون مستخدم بالفعل أو كلمة المرور غير مقبولة.'
        : status === 400 ? 'راجع البيانات وكلمة المرور ثم حاول تاني.'
        : status === 409 ? 'الحساب مرتبط بطلاب. احذف بيانات طلابه أولًا أو استخدم الإيقاف.'
        : status === 429 ? 'استنى دقيقة وحاول تاني.' : message;
    }
    throw new AdminRequestError(message);
  }
}

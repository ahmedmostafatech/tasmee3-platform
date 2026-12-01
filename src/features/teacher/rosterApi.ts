import { supabase } from '@/lib/supabase';

export interface StudentLoginCard { id: string; name: string; avatar: string; loginPin: string }

export async function provisionStudents(body: { classId: string; names: string[] } | { classId: string; action: 'reset_pin'; studentId: string }) {
  if (!supabase) throw new Error('الخدمة غير متاحة. حدّث الصفحة وحاول تاني.');
  const { data, error } = await supabase.functions.invoke<{ students: StudentLoginCard[] }>('teacher-roster-create', { body });
  if (error) {
    let message = 'تعذّر الاتصال بخدمة الطلاب. حاول تاني.';
    if (error.context instanceof Response) {
      const response = error.context;
      try {
        const payload = await response.json();
        if (payload.code && typeof payload.error === 'string') message = payload.error;
        else if (response.status === 401) message = 'جلسة الدخول انتهت. سجّل الدخول تاني.';
      } catch { /* Gateway responses may not contain JSON. */ }
    }
    throw new Error(message);
  }
  if (!data?.students?.length) throw new Error('لم تصل بيانات الدخول. حدّث الفصل قبل إعادة المحاولة.');
  if (data.students.some(student => !/^\d{4}$/.test(student.loginPin ?? ''))) {
    throw new Error('خدمة الطلاب محتاجة تحديث من مسؤول المنصة. حدّث الفصل قبل إعادة المحاولة.');
  }
  return data.students;
}

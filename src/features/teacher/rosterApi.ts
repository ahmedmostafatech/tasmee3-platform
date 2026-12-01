import { supabase } from '@/lib/supabase';
import { edgeErrorMessage } from '@/lib/edgeErrors';

export interface StudentLoginCard { id: string; name: string; avatar: string; loginPin: string }

export async function provisionStudents(body: { classId: string; names: string[] } | { classId: string; action: 'reset_pin'; studentId: string }) {
  if (!supabase) throw new Error('الخدمة غير متاحة. حدّث الصفحة وحاول تاني.');
  const { data, error } = await supabase.functions.invoke<{ students: StudentLoginCard[] }>('teacher-roster-create', { body });
  if (error) {
    throw new Error(await edgeErrorMessage(error, 'تعذّر الاتصال بخدمة الطلاب. حاول تاني.'));
  }
  if (!data?.students?.length) throw new Error('لم تصل بيانات الدخول. حدّث الفصل قبل إعادة المحاولة.');
  if (data.students.some(student => !/^\d{4}$/.test(student.loginPin ?? ''))) {
    throw new Error('خدمة الطلاب محتاجة تحديث من مسؤول المنصة. حدّث الفصل قبل إعادة المحاولة.');
  }
  return data.students;
}

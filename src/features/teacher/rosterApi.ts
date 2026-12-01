import { supabase } from '@/lib/supabase';
import { edgeErrorMessage } from '@/lib/edgeErrors';

export interface StudentLoginCard { id: string; name: string; avatar: string; loginPin: string }
export interface SavedStudentLoginCard extends Omit<StudentLoginCard, 'loginPin'> { loginPin: string | null }

export async function loadStudentLoginCards(classId: string): Promise<SavedStudentLoginCard[]> {
  if (!supabase) throw new Error('الخدمة غير متاحة. حدّث الصفحة وحاول تاني.');
  const { data, error } = await supabase.functions.invoke<{ students: SavedStudentLoginCard[] }>('teacher-roster-create', {
    body: { classId, action: 'list_login_cards' },
  });
  if (error) throw new Error(await edgeErrorMessage(error, 'تعذّر تحميل أكواد الطلاب. حاول تاني.'));
  if (!Array.isArray(data?.students) || data.students.some(student =>
    typeof student.id !== 'string' || typeof student.name !== 'string'
      || (student.loginPin !== null && !/^\d{4}$/.test(student.loginPin ?? '')))) {
    throw new Error('خدمة أكواد الطلاب محتاجة تحديث من مسؤول المنصة.');
  }
  return data.students;
}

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

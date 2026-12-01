import { supabase } from '@/lib/supabase';

export interface DifficultReviewSummary {
  words: number;
  assignments: number;
}

export async function requestDifficultWordReview(studentId: string): Promise<DifficultReviewSummary> {
  if (!supabase) throw new Error('المنصة غير متصلة. جرّبي تاني بعد الاتصال.');
  const { data, error } = await supabase.rpc('request_difficult_word_review', { p_student_id: studentId });
  if (error) throw new Error('تعذر إرسال تدريب الكلمات الصعبة. تأكدي من الاتصال وصلاحية الوصول للطالب، ثم جرّبي تاني.');
  if (!data || !Number.isSafeInteger(data.words) || data.words < 0
    || !Number.isSafeInteger(data.assignments) || data.assignments < 0 || data.assignments > data.words
    || (data.words > 0 && data.assignments === 0)) {
    throw new Error('استجابة التدريب غير مكتملة. جرّبي تاني.');
  }
  return { words: data.words, assignments: data.assignments };
}

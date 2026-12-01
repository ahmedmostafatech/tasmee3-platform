import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { requestDifficultWordReview } from './difficultReview';

export function DifficultWordReviewButton({ studentId, archived }: { studentId: string; archived: boolean }) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const busy = useRef(false);
  const request = async () => {
    if (busy.current || archived || sent) return;
    busy.current = true;
    setSending(true); setError(''); setMessage('');
    try {
      const result = await requestDifficultWordReview(studentId);
      setMessage(result.words
        ? `تم تجهيز ${result.words} كلمة في ${result.assignments} درس. يظهر التدريب في صفحة دروس الطالب عند تحديثها أو تسجيل الدخول.`
        : 'لا توجد كلمات صعبة حاليًا في الواجبات النشطة لهذا الطالب.');
      setSent(result.words > 0);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'تعذر إرسال التدريب. جرّبي تاني.');
    } finally { busy.current = false; setSending(false); }
  };
  return <section className="space-y-2 no-print" aria-label="تدريب الكلمات الصعبة للطالب">
    <Button theme="staff" type="button" disabled={archived || sending || sent} onClick={() => { void request(); }}>
      {sending ? 'جاري تجهيز التدريب…' : 'إعادة تدريب الكلمات الصعبة'}
    </Button>
    <p className="text-sm text-slate-600 leading-6">{archived
      ? 'الطالب مؤرشف. التدريب متاح للطلاب النشطين فقط.'
      : 'مراجعة خاصة بالطالب حسب أحدث محاولة لكل كلمة في كل سجله، للواجبات النشطة فقط. تشمل المحاولات التي تضمنت أخطاء أو تلميحات، حتى لو كانت الإجابة النهائية صحيحة.'}</p>
    {message && <p role="status" className="text-sm text-indigo-800 leading-6">{message}</p>}
    {error && <p role="alert" className="text-sm text-amber-900 leading-6">{error}</p>}
  </section>;
}

import { useEffect, useRef, useState } from 'react';
import { Copy, Share2 } from 'lucide-react';
import { Button } from '@/components/ui';
import { createParentReport, type ParentReportInput } from './parentReportText';

export function ParentReport(props: ParentReportInput) {
  const report = createParentReport(props);
  const preview = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  useEffect(() => { setFeedback(''); }, [report]);

  const copy = async (sharedFallback = false) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(report);
      setFeedback(sharedFallback ? 'المشاركة غير متاحة حاليًا؛ تم نسخ التقرير، ويمكنك لصقه في رسالة لولي الأمر.' : 'تم نسخ تقرير ولي الأمر.');
    } catch {
      preview.current?.focus();
      preview.current?.select();
      setFeedback('حدّدي نص التقرير وانسخيه يدويًا لمشاركته مع ولي الأمر.');
    }
  };

  const handleCopy = async () => {
    setBusy(true); setFeedback('');
    try { await copy(); } finally { setBusy(false); }
  };

  const handleShare = async () => {
    setBusy(true); setFeedback('');
    try {
      if (!navigator.share) { await copy(true); return; }
      try {
        await navigator.share({ title: 'تقرير تسميع لولي الأمر', text: report });
        setFeedback('تمت مشاركة تقرير ولي الأمر.');
      } catch (error) {
        if (typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError') return;
        await copy(true);
      }
    } finally { setBusy(false); }
  };

  return <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3" aria-label="تقرير مختصر لولي الأمر">
    <h3 className="font-bold">تقرير مختصر لولي الأمر</h3>
    <p className="text-sm text-slate-600">يمكنك نسخ الملخّص أو مشاركته مع ولي الأمر.</p>
    <textarea ref={preview} aria-label="نص تقرير ولي الأمر" readOnly value={report} rows={10}
      className="w-full min-h-44 rounded-lg border border-slate-300 bg-white p-3 text-sm leading-7 text-slate-800 focus-visible:outline-indigo-600" dir="rtl" />
    <div className="flex flex-wrap gap-2">
      <Button theme="staff" variant="outline" type="button" disabled={busy} onClick={() => { void handleCopy(); }}><Copy className="w-4 h-4 me-2" />نسخ تقرير ولي الأمر</Button>
      <Button theme="staff" variant="outline" type="button" disabled={busy} onClick={() => { void handleShare(); }}><Share2 className="w-4 h-4 me-2" />مشاركة تقرير ولي الأمر</Button>
    </div>
    <p role="status" className="text-sm text-indigo-800" aria-live="polite">{feedback}</p>
  </section>;
}

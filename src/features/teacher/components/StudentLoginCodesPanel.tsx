import { useEffect, useState } from 'react';
import { Copy, Printer, RefreshCw } from 'lucide-react';
import { Button, Card, toast } from '@/components/ui';
import { loadStudentLoginCards, type SavedStudentLoginCard, type StudentLoginCard } from '../rosterApi';

interface Props {
  classId: string;
  classCode: string;
  className: string;
  isResetting: boolean;
  onReset: (student: { id: string; display_name: string }) => Promise<StudentLoginCard[] | undefined>;
  onPrint: (cards: StudentLoginCard[]) => void;
}

export function StudentLoginCodesPanel({ classId, classCode, className, isResetting, onReset, onPrint }: Props) {
  const [cards, setCards] = useState<SavedStudentLoginCard[] | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const link = new URL('/student/login', window.location.origin);
  link.searchParams.set('classCode', classCode);

  useEffect(() => {
    let active = true;
    setCards(null); setError(''); setLoading(true);
    void loadStudentLoginCards(classId).then(data => {
      if (active) setCards(data);
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'حاولي مرة أخرى.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [classId, revision]);

  const available = (cards ?? []).filter((card): card is StudentLoginCard => card.loginPin !== null);
  const missing = (cards?.length ?? 0) - available.length;
  const copy = async (text: string) => {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      toast.success('تم نسخ بيانات الدخول');
    } catch { window.prompt('انسخي بيانات الدخول', text); }
  };
  const shareText = (card: StudentLoginCard) => `${card.name}\nالفصل: ${className}\nكود الفصل: ${classCode}\nكود الدخول: ${card.loginPin}\n${link.toString()}`;

  return <section className="space-y-4" aria-label="أكواد دخول طلاب الفصل">
    <Card theme="staff" className="space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-xl font-bold text-slate-800">أكواد دخول الطلاب</h2>
          <p className="mt-1 text-sm text-slate-500">اعرضي الأرقام وانسخيها أو اطبعي البطاقات للتوزيع. العرض والطباعة لا يغيّران أي كود.</p></div>
        <Button theme="staff" variant="outline" disabled={loading || isResetting} onClick={() => setRevision(value => value + 1)}>
          <RefreshCw className="me-2 h-4 w-4" />تحديث الأكواد
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button theme="staff" variant="primary" disabled={!available.length || isResetting} onClick={() => onPrint(available)}>
          <Printer className="me-2 h-4 w-4" />{missing ? 'طباعة البطاقات المتاحة' : 'طباعة كل البطاقات'}
        </Button>
        <Button theme="staff" variant="outline" disabled={!available.length || isResetting} onClick={() => { void copy(available.map(shareText).join('\n\n')); }}>
          <Copy className="me-2 h-4 w-4" />نسخ كل الأكواد
        </Button>
      </div>
      {cards && <p className="text-sm text-slate-500">{available.length} كود متاح من {cards.length} طالب. النسخ والطباعة يشملان الأكواد المتاحة فقط.</p>}
      {missing > 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-7 text-amber-900" role="status">
        {missing} من الأرقام القديمة غير محفوظ للعرض. سيظهر الرقم بعد أول دخول صحيح للطالب، أو يمكنك اختيار «رقم دخول جديد» لتغييره صراحةً. أرقام الطلاب الحالية لم تتغير.
      </p>}
    </Card>
    {loading && <p role="status" className="text-slate-500">جاري تحميل أكواد الطلاب…</p>}
    {error && <div role="alert" className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
      <p>تعذّر تحميل أكواد الطلاب. {error}</p>
      <Button theme="staff" variant="outline" onClick={() => setRevision(value => value + 1)}>إعادة المحاولة</Button>
    </div>}
    {cards?.length === 0 && <Card theme="staff" className="p-6 text-slate-500">لا يوجد طلاب في الفصل حتى الآن.</Card>}
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{cards?.map(card => <article key={card.id} aria-label={`بطاقة دخول ${card.name}`} className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="break-words text-lg font-bold text-slate-800">{card.name}</h3>
      {card.loginPin ? <>
        <p className="text-xs text-slate-500">كود دخول الطالب</p>
        <p dir="ltr" className="font-mono text-3xl font-bold tracking-[0.3em] text-indigo-700">{card.loginPin}</p>
        <Button theme="staff" variant="outline" aria-label={`نسخ كود ${card.name}`} onClick={() => { void copy(shareText(card as StudentLoginCard)); }}><Copy className="me-2 h-4 w-4" />نسخ الكود والرابط</Button>
        <Button theme="staff" variant="ghost" aria-label={`طباعة بطاقة ${card.name}`} onClick={() => onPrint([card as StudentLoginCard])}><Printer className="me-2 h-4 w-4" />طباعة البطاقة</Button>
      </> : <p className="text-sm text-amber-800">غير محفوظ للعرض</p>}
      <div><Button theme="staff" variant="ghost" disabled={isResetting} onClick={() => {
        void onReset({ id: card.id, display_name: card.name }).then(result => {
          if (result) setRevision(value => value + 1);
        });
      }}>رقم دخول جديد</Button></div>
    </article>)}</div>
  </section>;
}

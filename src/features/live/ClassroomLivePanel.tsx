import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { avatarEmoji } from '@/features/student/api';
import { loadClassroomLive } from './api';
import { isProgressStale, latestProgressByStudent, type ClassroomLiveSnapshot, type LiveProgressRow } from './progress';

function progressLabel(row: LiveProgressRow | undefined, now: number): string {
  if (!row) return 'لم يبدأ بعد';
  if (row.status === 'completed') return 'أكمل التدريب';
  if (row.status === 'left') return 'غادر التدريب';
  if (isProgressStale(row, now)) return 'التحديث متوقف';
  if (row.status === 'word_complete') return 'أنهى الكلمة';
  return 'يحل الآن';
}

export function ClassroomLivePanel({ classId }: { classId: string }) {
  const [data, setData] = useState<ClassroomLiveSnapshot | null>(null);
  const [assignmentId, setAssignmentId] = useState('');
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    let active = true;
    let loading = false;
    const refresh = async () => {
      if (!active || loading || document.visibilityState === 'hidden') return;
      loading = true;
      setNow(Date.now());
      setRefreshing(true);
      try {
        const snapshot = await loadClassroomLive(classId);
        if (!active) return;
        setData(snapshot);
        setAssignmentId(current => snapshot.assignments.some(item => item.id === current)
          ? current : snapshot.assignments[0]?.id ?? '');
        setLastUpdated(Date.now());
        setError(false);
      } catch {
        if (active) setError(true);
      } finally {
        loading = false;
        if (active) setRefreshing(false);
      }
    };
    const onResume = () => { void refresh(); };
    refreshRef.current = onResume;
    void refresh();
    const timer = window.setInterval(onResume, 3000);
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('online', onResume);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('online', onResume);
    };
  }, [classId]);

  const latest = useMemo(() => latestProgressByStudent(data?.progress ?? [], assignmentId), [data, assignmentId]);
  const selectedAssignment = data?.assignments.find(item => item.id === assignmentId);
  const activeCount = [...latest.values()].filter(row => row.status !== 'completed' && row.status !== 'left' && !isProgressStale(row, now)).length;
  const completeCount = [...latest.values()].filter(row => row.status === 'completed').length;

  return <section className="space-y-4" aria-label="المتابعة المباشرة للفصل">
    <Card theme="staff" className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2"><Activity className="h-5 w-5 text-indigo-600" />متابعة مباشرة</h2>
          <p className="text-sm text-slate-500 mt-1">الكلمة الحالية والمساعدات المستخدمة لكل طالب. تتجدد البيانات كل ٣ ثوانٍ، وحالة الاتصال كل ١٥ ثانية.</p>
        </div>
        <Button theme="staff" variant="outline" type="button" disabled={refreshing} onClick={() => refreshRef.current()}>
          <RefreshCw className={`h-4 w-4 me-2 ${refreshing ? 'animate-spin' : ''}`} />تحديث الآن
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-sm text-slate-700 flex-1 min-w-0">
          التدريب
          <select className="w-full rounded-lg border border-slate-300 bg-white p-2.5" value={assignmentId} onChange={event => setAssignmentId(event.target.value)} disabled={!data?.assignments.length}>
            {!data?.assignments.length && <option value="">لا توجد تدريبات مفعلة</option>}
            {data?.assignments.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
        <p className="text-sm text-slate-600 pb-2">يحل الآن: <strong>{activeCount}</strong> · أكملوا: <strong>{completeCount}</strong> / {data?.students.length ?? 0}</p>
      </div>
      <p className={`text-xs ${error ? 'text-rose-700' : 'text-slate-500'}`} role="status">
        {lastUpdated ? `آخر تحديث ناجح: ${new Date(lastUpdated).toLocaleTimeString('ar-EG')}` : 'بانتظار أول تحديث'}
        {error ? ' — الاتصال بالمتابعة متعذر؛ البيانات المعروضة قديمة.' : ''}
      </p>
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">تعذّر تحميل المتابعة المباشرة. تحقق من الاتصال وتطبيق تحديث قاعدة البيانات، ثم اضغط «تحديث الآن».</p>}
    </Card>
    {data && !data.students.length && <Card theme="staff" className="p-6 text-slate-500">أضف طلابًا للفصل لبدء متابعتهم هنا.</Card>}
    {data && !data.assignments.length && <Card theme="staff" className="p-6 text-slate-500">عيّن درسًا لهذا الفصل أولًا، ثم افتح تبويب المتابعة أثناء تدريب الطلاب.</Card>}
    {selectedAssignment && <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {data?.students.map(student => {
        const row = latest.get(student.id);
        const total = row?.total_words ?? selectedAssignment.total_words;
        const complete = Math.min(row?.completed_words ?? 0, total);
        const connected = row && row.status !== 'left' && row.status !== 'completed' && !isProgressStale(row, now);
        const helps = row?.help_counts;
        return <Card key={student.id} theme="staff" className="p-4 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-slate-800 break-words"><span aria-hidden="true" className="me-2">{avatarEmoji[student.avatar] ?? '🦉'}</span>{student.display_name}</h3>
            <span className={`text-xs rounded-full px-2 py-1 whitespace-nowrap ${connected ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{progressLabel(row, now)}</span>
          </div>
          <div>
            <div className="text-xs text-slate-500 flex justify-between mb-1"><span>الكلمات المكتملة</span><span>{complete} / {total}</span></div>
            <progress className="w-full h-2 accent-indigo-600" max={Math.max(total, 1)} value={complete} aria-label={`تقدم ${student.display_name}`} />
          </div>
          <p className="text-sm text-slate-700">{row ? <>الكلمة {Math.min(row.word_index + 1, total)}: <strong dir="auto">{row.word_text ?? 'غير متاحة'}</strong></> : 'بانتظار بدء الطالب'}</p>
          <p className="text-xs text-slate-500">مساعدات التدريب</p>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-amber-50 p-2"><dt className="text-amber-900">💡 تلميح حرف</dt><dd className="font-bold mt-1">{helps?.letter_hint ?? 0}</dd></div>
            <div className="rounded-lg bg-indigo-50 p-2"><dt className="text-indigo-900">🔊 سماع الكلمة</dt><dd className="font-bold mt-1">{helps?.listen ?? 0}</dd></div>
            <div className="rounded-lg bg-sky-50 p-2"><dt className="text-sky-900">🐢 نطق بطيء</dt><dd className="font-bold mt-1">{helps?.slow_listen ?? 0}</dd></div>
            <div className="rounded-lg bg-violet-50 p-2"><dt className="text-violet-900">🎤 استخدام الميكروفون</dt><dd className="font-bold mt-1">{helps?.microphone ?? 0}</dd></div>
          </dl>
          {row && <p className="text-xs text-slate-500">أخطاء التدريب: {row.mistakes} · آخر نشاط: {new Date(row.updated_at).toLocaleTimeString('ar-EG')}{isProgressStale(row, now) ? ' · قد يكون الطالب دون اتصال' : ''}</p>}
        </Card>;
      })}
    </div>}
  </section>;
}

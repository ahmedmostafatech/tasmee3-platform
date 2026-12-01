import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Download, Printer, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Button, Card, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Skeleton } from '@/components/ui';
import { attemptsByDay, commonLetterErrors, formatDuration, heatmap, studentResults, weakestWords, wordResults } from './analytics';
import { loadClassResults, MAX_DETAIL_ATTEMPTS, validateRange } from './api';
import { downloadCsv } from './csv';
import { TrendChart } from './TrendChart';
import { DifficultWordReviewButton } from './DifficultWordReviewButton';
import { ParentReport } from './ParentReport';
import type { ClassResults, ResultAttempt, ResultStudent } from './types';
import './results.css';

const percentage = (value: number | null) => value === null ? '—' : `${value}%`;
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString('ar-EG-u-nu-latn') : 'لا يوجد نشاط';
const today = () => new Date().toISOString().slice(0, 10);
const monthAgo = () => { const value = new Date(); value.setUTCDate(value.getUTCDate() - 29); return value.toISOString().slice(0, 10); };

export function TeacherResultsPage() {
  const { classId, studentId } = useParams<{ classId: string; studentId: string }>();
  const navigate = useNavigate();
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const loadClasses = useCallback(async () => {
    setLoading(true); setError(false);
    if (!supabase) { setError(true); setLoading(false); return; }
    const { data, error: requestError } = await supabase.from('classes').select('id,name').eq('archived', false).order('name');
    if (requestError) setError(true); else setClasses(data ?? []);
    setLoading(false);
  }, []);
  useEffect(() => { void loadClasses(); }, [loadClasses]);
  return <div className="teacher-results space-y-6 max-w-7xl mx-auto">
    <header className="results-page-header no-print">
      <div><h1 className="text-2xl font-bold">النتائج والتقدّم</h1><p className="text-sm text-slate-500 mt-2">شوف مشاركة طلابك والكلمات اللي محتاجة تدريب أكتر.</p></div>
      <label className="results-field">الفصل
        <select aria-label="اختار الفصل" value={classId ?? ''} onChange={event => navigate(event.target.value ? `/teacher/results/${event.target.value}` : '/teacher/results')} disabled={loading}>
          <option value="">اختار الفصل</option>
          {classes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
    </header>
    {loading ? <Skeleton className="h-20 w-full no-print" /> : error ? <Card theme="staff" className="no-print" role="alert"><p>تعذر تحميل قائمة الفصول.</p><Button theme="staff" variant="outline" onClick={() => { void loadClasses(); }}>جرّب تاني</Button></Card> : null}
    {classId ? <ClassResultsPanel key={classId} classId={classId} initialStudentId={studentId} /> : !loading && !error ? <Card theme="staff" className="p-10 text-center">
      <h2 className="text-lg font-bold">{classes.length ? 'اختار فصل علشان تشوف نتائجه' : 'لسه مفيش فصول نشطة'}</h2>
      {!classes.length && <Link to="/teacher/classes" className="inline-block mt-3 text-indigo-700 underline">افتح فصولي</Link>}
    </Card> : null}
  </div>;
}

export function ClassResultsPanel({ classId, initialStudentId }: { classId: string; initialStudentId?: string }) {
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);
  const [range, setRange] = useState(() => ({ from: monthAgo(), to: today() }));
  const [data, setData] = useState<ClassResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [studentId, setStudentId] = useState<string | null>(initialStudentId ?? null);
  const [wordPage, setWordPage] = useState(0);
  const [studentPage, setStudentPage] = useState(0);
  const [dailyOpen, setDailyOpen] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      setData(await loadClassResults(classId, range.from, range.to));
      setWordPage(0); setStudentPage(0);
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'تعذر تحميل النتائج'); }
    finally { setLoading(false); }
  }, [classId, range]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => setStudentId(initialStudentId ?? null), [initialStudentId]);
  const analysis = useMemo(() => {
    if (!data) return null;
    return {
      students: studentResults(data.students, data.attempts),
      words: wordResults(data.words, data.attempts),
      weak: weakestWords(data.words, data.attempts),
      cells: heatmap(data.attempts),
      trend: attemptsByDay(data.attempts, range.from, range.to),
      letters: commonLetterErrors(data.words, data.attempts, data.class.strict_arabic),
    };
  }, [data, range]);
  const selectedStudent = data?.students.find(student => student.id === studentId);
  const exportAttempts = (onlyStudent?: ResultStudent) => {
    if (!data) return;
    const names = new Map(data.students.map(student => [student.id, student.display_name]));
    const words = new Map(data.words.map(word => [word.id, word.text]));
    const attempts = onlyStudent ? data.attempts.filter(attempt => attempt.student_id === onlyStudent.id) : data.attempts;
    downloadCsv(`tasmee3-results-${data.class.id}-${range.from}-${range.to}.csv`, [
      ['الفصل', 'الطالب', 'الكلمة', 'الإجابة', 'صحيحة', 'أخطاء', 'تلميحات', 'المدة بالثواني', 'النمط', 'التاريخ UTC'],
      ...attempts.map(attempt => [data.class.name, names.get(attempt.student_id) ?? '', words.get(attempt.word_id) ?? '',
        attempt.typed, attempt.correct ? 'نعم' : 'لا', attempt.mistakes, attempt.hints, attempt.ms / 1000, attempt.mode, attempt.created_at]),
    ]);
  };
  return <section className="teacher-results results-report space-y-6" aria-label="تقرير نتائج الفصل">
    <form className="results-filters no-print" onSubmit={event => {
      event.preventDefault();
      const rangeError = validateRange(from, to);
      if (rangeError) { setError(rangeError); return; }
      setRange({ from, to });
    }}>
      <label className="results-field">من تاريخ<input type="date" aria-label="من تاريخ" value={from} onChange={event => setFrom(event.target.value)} required /></label>
      <label className="results-field">إلى تاريخ<input type="date" aria-label="إلى تاريخ" value={to} onChange={event => setTo(event.target.value)} required /></label>
      <Button theme="staff" type="submit" disabled={loading}>عرض النتائج</Button>
      <Button theme="staff" variant="outline" type="button" onClick={() => { void load(); }} disabled={loading} aria-label="تحديث النتائج"><RefreshCw className="w-4 h-4" /></Button>
    </form>
    {loading ? <div role="status" className="space-y-4"><p>جاري تحميل النتائج…</p><Skeleton className="h-24 w-full" /><Skeleton className="h-64 w-full" /></div>
      : error ? <Card theme="staff" role="alert" className="space-y-3"><p>{error}</p><Button theme="staff" variant="outline" onClick={() => { void load(); }}>جرّب تاني</Button></Card>
      : data && analysis ? <>
        <div className="results-page-header">
          <div><h2 className="text-xl font-bold">نتائج {data.class.name}</h2><p className="text-sm text-slate-500 mt-2">من {range.from} إلى {range.to} · الأيام بتوقيت UTC</p></div>
          <div className="flex flex-wrap gap-2 no-print">
            <Button theme="staff" variant="outline" onClick={() => exportAttempts()} disabled={!data.attempts.length}><Download className="w-4 h-4 me-2" />تصدير CSV</Button>
            <Button theme="staff" variant="outline" onClick={() => window.print()}><Printer className="w-4 h-4 me-2" />طباعة / PDF</Button>
          </div>
        </div>
        {data.truncated && <p role="status" className="results-notice">إجمالي المؤشرات أدناه يشمل كل {data.total_attempts} محاولة. التفاصيل والرسم والتصدير يعرضوا أحدث {MAX_DETAIL_ATTEMPTS} محاولة فقط؛ قلّل الفترة علشان تشوف تفاصيل كاملة.</p>}
        <div className="results-kpis">
          <Metric title="المشاركة" value={`${data.summary.participants} / ${data.students.length}`} description="طلاب شاركوا من إجمالي المسجلين، بما فيهم المؤرشفين" />
          <Metric title="دقة الإجابات" value={data.summary.attempts ? percentage(Math.round(data.summary.correct / data.summary.attempts * 1000) / 10) : '—'} description="الإجابات الصحيحة ÷ كل المحاولات" />
          <Metric title="المحاولات" value={String(data.summary.attempts)} description="كل المحاولات خلال الفترة" />
          <Metric title="وقت التدريب" value={formatDuration(data.summary.total_ms)} description={data.summary.attempts ? `متوسط ${Math.round(data.summary.total_ms / data.summary.attempts / 100) / 10} ثانية للمحاولة` : 'لسه مفيش محاولات'} />
        </div>
        {!data.attempts.length && <Card theme="staff" className="p-8 text-center"><h3 className="font-bold">لسه مفيش تدريب في الفترة دي</h3><p className="text-sm text-slate-500 mt-2">جرّب فترة أوسع، أو عيّن درس للفصل علشان يبدأ الطلاب.</p><Link to="/teacher/lessons" className="inline-block mt-3 text-indigo-700 underline no-print">افتح الدروس</Link></Card>}
        <Card theme="staff" className="results-section">
          <h3 className="text-lg font-bold mb-4">النشاط عبر الأيام</h3>
          <TrendChart points={analysis.trend} />
          <details open={dailyOpen} onToggle={event => setDailyOpen(event.currentTarget.open)}>
            <summary className="cursor-pointer text-sm text-indigo-700 py-3">البيانات اليومية للرسم</summary>
            <div className="results-table-scroll"><table className="results-table"><caption className="sr-only">أعداد المحاولات والدقة اليومية</caption><thead><tr><th>اليوم UTC</th><th>المحاولات</th><th>الصحيحة</th><th>الدقة</th><th>الطلاب</th><th>المدة</th></tr></thead><tbody>
              {analysis.trend.map(point => <tr key={point.date}><th scope="row" dir="ltr">{point.date}</th><td>{point.attempts}</td><td>{point.correct}</td><td>{percentage(point.accuracy)}</td><td>{point.participants}</td><td>{formatDuration(point.totalMs)}</td></tr>)}
            </tbody></table></div>
          </details>
        </Card>
        <Card theme="staff" className="results-section">
          <div className="results-page-header mb-4"><div><h3 className="text-lg font-bold">الطالب × الكلمة</h3><p className="text-xs text-slate-500 mt-2">النسبة توضح دقة كل المحاولات. الشرطة تعني إن الطالب لسه ما جرّبش الكلمة.</p></div></div>
          {!data.students.length || !data.words.length ? <p className="text-sm text-slate-500">أضف طلاب وعيّن درس علشان تظهر خريطة الكلمات.</p> : <>
            <p className="hidden print:block text-xs mb-3">خريطة الكلمات المطبوعة تشمل الطلاب {studentPage * 20 + 1}–{Math.min(data.students.length, studentPage * 20 + 20)} والكلمات {wordPage * 10 + 1}–{Math.min(data.words.length, wordPage * 10 + 10)}. ملخّص كل الطلاب موجود في الجدول التالي، والتفاصيل الكاملة في ملف CSV.</p>
            <div className="results-table-scroll"><table className="results-table results-heatmap"><caption className="sr-only">دقة كل طالب في كل كلمة</caption>
              <thead><tr><th scope="col">الطالب</th>{data.words.slice(wordPage * 10, wordPage * 10 + 10).map(word => <th key={word.id} scope="col" lang={word.lang} dir={word.lang === 'ar' ? 'rtl' : 'ltr'}>{word.text}</th>)}</tr></thead>
              <tbody>{data.students.slice(studentPage * 20, studentPage * 20 + 20).map(student => <tr key={student.id}>
                <th scope="row"><button className="text-indigo-700 underline text-start min-h-11" onClick={() => setStudentId(student.id)}>{student.display_name}</button></th>
                {data.words.slice(wordPage * 10, wordPage * 10 + 10).map(word => {
                  const cell = analysis.cells.get(`${student.id}:${word.id}`);
                  const band = cell ? cell.accuracy! >= 80 ? 'strong' : cell.accuracy! >= 50 ? 'practice' : 'support' : 'empty';
                  return <td key={word.id}><span className="results-heat-cell" data-band={band} title={cell ? `${cell.correct} صحيحة من ${cell.attempts} محاولة` : 'لم يتدرب بعد'}>{percentage(cell?.accuracy ?? null)}</span></td>;
                })}
              </tr>)}</tbody>
            </table></div>
            <div className="results-pagination no-print">
              <Pager title="الكلمات" page={wordPage} total={Math.ceil(data.words.length / 10)} onChange={setWordPage} />
              <Pager title="الطلاب" page={studentPage} total={Math.ceil(data.students.length / 20)} onChange={setStudentPage} />
            </div>
          </>}
          <p className="text-xs text-slate-500 mt-3">80% فأكثر: متمكن · 50–79%: يتدرّب · أقل من 50%: يحتاج دعم. النسبة مكتوبة داخل كل خلية.</p>
        </Card>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <Card theme="staff" className="results-section"><h3 className="text-lg font-bold mb-4">كلمات محتاجة تدريب أكتر</h3>
            {analysis.weak.length ? <div className="results-table-scroll"><table className="results-table"><thead><tr><th>الكلمة</th><th>الدقة</th><th>المحاولات</th><th>تلميحات</th></tr></thead><tbody>
              {analysis.weak.slice(0, 15).map(row => <tr key={row.word.id}><th scope="row" dir={row.word.lang === 'ar' ? 'rtl' : 'ltr'}>{row.word.text}</th><td>{percentage(row.accuracy)}</td><td>{row.attempts}</td><td>{row.hints}</td></tr>)}
            </tbody></table></div> : <p className="text-sm text-slate-500">لسه مفيش بيانات عن الكلمات.</p>}
          </Card>
          <Card theme="staff" className="results-section"><h3 className="text-lg font-bold mb-4">أخطاء الحروف المتكررة</h3>
            <p className="text-xs text-slate-500 mb-3">تحليل الإجابات النهائية غير الصحيحة. الحروف المرفوضة أثناء التدريب الموجّه مش محفوظة، فمش داخلة في التحليل.</p>
            {analysis.letters.length ? <div className="results-table-scroll"><table className="results-table"><thead><tr><th>المطلوب</th><th>المكتوب</th><th>التكرار</th></tr></thead><tbody>
              {analysis.letters.slice(0, 15).map(row => <tr key={JSON.stringify([row.expected, row.actual])}><td>{row.expected || 'حرف زائد'}</td><td>{row.actual || 'حرف ناقص'}</td><td>{row.count}</td></tr>)}
            </tbody></table></div> : <p className="text-sm text-slate-500">مفيش أخطاء حروف في الإجابات النهائية المسجلة.</p>}
          </Card>
        </div>
        <Card theme="staff" className="results-section"><h3 className="text-lg font-bold mb-4">ملخّص الطلاب</h3>
          <div className="results-table-scroll"><table className="results-table"><thead><tr><th>الطالب</th><th>المحاولات</th><th>كلمات تدرّب عليها</th><th>الدقة</th><th>المدة</th><th>آخر تدريب</th></tr></thead><tbody>
            {analysis.students.map(row => <tr key={row.student.id}><th scope="row"><button className="text-indigo-700 underline min-h-11 text-start" onClick={() => setStudentId(row.student.id)}>{row.student.display_name}</button>{row.student.archived && <span className="text-xs text-slate-500 ms-2">مؤرشف</span>}</th>
              <td>{row.attempts}</td><td>{row.wordsPracticed}</td><td>{percentage(row.accuracy)}</td><td>{formatDuration(row.totalMs)}</td><td className="text-xs">{dateLabel(row.lastPractice)}</td></tr>)}
            {!analysis.students.length && <tr><td colSpan={6}>لسه مفيش طلاب في الفصل.</td></tr>}
          </tbody></table></div>
        </Card>
        {selectedStudent && <StudentDetail student={selectedStudent} attempts={data.attempts.filter(attempt => attempt.student_id === selectedStudent.id)} data={data} range={range}
          onClose={() => setStudentId(null)} onExport={() => exportAttempts(selectedStudent)} />}
      </> : null}
  </section>;
}

function Metric({ title, value, description }: { title: string; value: string; description: string }) {
  return <Card theme="staff"><h3 className="text-sm font-semibold text-slate-600">{title}</h3><p className="text-2xl font-bold mt-3 text-indigo-800" dir="auto">{value}</p><p className="text-xs text-slate-500 mt-3 leading-6">{description}</p></Card>;
}

function Pager({ title, page, total, onChange }: { title: string; page: number; total: number; onChange: (page: number) => void }) {
  if (total <= 1) return null;
  return <div className="flex items-center gap-2 text-sm"><span>{title}: {page + 1} / {total}</span>
    <Button theme="staff" variant="outline" disabled={page === 0} onClick={() => onChange(page - 1)} aria-label={`صفحة ${title} السابقة`}>السابق</Button>
    <Button theme="staff" variant="outline" disabled={page + 1 >= total} onClick={() => onChange(page + 1)} aria-label={`صفحة ${title} التالية`}>التالي</Button>
  </div>;
}

function StudentDetail({ student, attempts, data, range, onClose, onExport }: {
  student: ResultStudent; attempts: ResultAttempt[]; data: ClassResults; range: { from: string; to: string }; onClose: () => void; onExport: () => void;
}) {
  const words = wordResults(data.words, attempts).filter(row => row.attempts);
  const summary = studentResults([student], attempts)[0];
  const byWord = new Map(data.words.map(word => [word.id, word]));
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent theme="staff" className="max-w-4xl max-h-[90dvh] overflow-y-auto" dir="rtl">
    <DialogHeader><DialogTitle>تفاصيل الطالب: {student.display_name}</DialogTitle><DialogDescription>نتائج الطالب خلال نفس الفترة المختارة للفصل{data.truncated ? '، ضمن المحاولات المعروضة فقط' : ''}.</DialogDescription></DialogHeader>
    <div className="results-kpis"><Metric title="المحاولات" value={String(summary.attempts)} description={`${summary.wordsPracticed} كلمة`} /><Metric title="الدقة" value={percentage(summary.accuracy)} description={`${summary.correct} إجابة صحيحة`} /><Metric title="وقت التدريب" value={formatDuration(summary.totalMs)} description={`آخر نشاط: ${dateLabel(summary.lastPractice)}`} /></div>
    <Button theme="staff" variant="outline" className="w-fit" onClick={onExport} disabled={!attempts.length}>تصدير نتائج الطالب CSV</Button>
    <DifficultWordReviewButton key={student.id} studentId={student.id} archived={student.archived} />
    <ParentReport student={student} attempts={attempts} words={data.words} className={data.class.name} range={range} truncated={data.truncated} />
    <h3 className="font-bold">تقدّم الكلمات</h3>
    <div className="results-table-scroll"><table className="results-table"><thead><tr><th>الكلمة</th><th>الدقة</th><th>المحاولات</th><th>الأخطاء</th><th>التلميحات</th></tr></thead><tbody>
      {words.map(row => <tr key={row.word.id}><th scope="row">{row.word.text}</th><td>{percentage(row.accuracy)}</td><td>{row.attempts}</td><td>{row.mistakes}</td><td>{row.hints}</td></tr>)}
      {!words.length && <tr><td colSpan={5}>الطالب لسه ما تدرّبش خلال الفترة دي.</td></tr>}
    </tbody></table></div>
    <h3 className="font-bold">آخر 50 محاولة</h3>
    <div className="results-table-scroll"><table className="results-table"><thead><tr><th>الكلمة</th><th>الإجابة</th><th>النتيجة</th><th>التاريخ</th></tr></thead><tbody>
      {[...attempts].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50).map(attempt => <tr key={attempt.id}><th scope="row">{byWord.get(attempt.word_id)?.text}</th><td dir="auto">{attempt.typed}</td><td>{attempt.correct ? 'صحيحة' : 'تحتاج تدريب'}</td><td className="text-xs">{dateLabel(attempt.created_at)}</td></tr>)}
      {!attempts.length && <tr><td colSpan={4}>مفيش محاولات مسجلة.</td></tr>}
    </tbody></table></div>
  </DialogContent></Dialog>;
}

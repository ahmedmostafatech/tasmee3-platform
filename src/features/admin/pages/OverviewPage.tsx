import { Link } from 'react-router-dom';
import { Card } from '@/components/ui';
import { useAdminData } from '../useAdminData';
import type { AdminOverview } from '../types';
import { AdminState } from '../components/AdminState';
import { ActivityChart } from '../components/ActivityChart';

const labels: Record<keyof AdminOverview['kpis'], string> = {
  teachers: 'المعلّمون', classes: 'الفصول', students: 'الطلاب', attempts_today: 'محاولات اليوم', attempts_7d: 'محاولات 7 أيام',
  dau: 'نشطون اليوم', wau: 'نشطون خلال أسبوع', lockouts: 'حسابات مقفولة مؤقتًا', failed_logins_7d: 'دخول غير ناجح خلال أسبوع',
};

export function OverviewPage() {
  const state = useAdminData<AdminOverview>('overview');
  return <div className="space-y-6"><h1 className="admin-title">نظرة عامة</h1><p className="admin-description">مؤشرات الاستخدام والحسابات على مستوى المنصة. الأيام محسوبة بتوقيت قاعدة البيانات.</p>
    <AdminState {...state}>{state.data && <>
      <section className="admin-kpis">{Object.entries(labels).map(([key, label]) => <Card theme="staff" key={key}>
        <p className="text-sm text-slate-600">{label}</p><p className="mt-2 text-3xl font-bold tabular-nums">{state.data!.kpis[key as keyof typeof labels]}</p>
      </Card>)}</section>
      <Card theme="staff"><ActivityChart points={state.data.activity} /></Card>
      <Card theme="staff"><h2 className="text-lg font-bold mb-4">أكثر الفصول نشاطًا</h2>
        {!state.data.top_classes.length ? <p>لا يوجد نشاط مسجّل حتى الآن.</p> : <ul className="divide-y">{state.data.top_classes.map(classroom => <li className="py-3 flex justify-between gap-3" key={classroom.id}>
          <Link className="text-indigo-700 underline" to={`/admin/classes?query=${encodeURIComponent(classroom.name)}`}>{classroom.name}</Link><span>{classroom.attempts} محاولة</span>
        </li>)}</ul>}
      </Card>
    </>}</AdminState>
  </div>;
}

import { Card } from '@/components/ui';
import { useAdminData } from '../useAdminData';
import type { AdminHealth, FeatureFlag } from '../types';
import { AdminState } from '../components/AdminState';
import { formatAdminDate } from '../format';

export function HealthPage() {
  const state = useAdminData<AdminHealth>('health');
  const settings = useAdminData<{ items: FeatureFlag[] }>('settings');
  const configured = settings.data?.items.find(item => item.key === 'uptime_monitor' && item.enabled)?.meta.url;
  let uptime: string | null = null;
  try { if (typeof configured === 'string' && new URL(configured).protocol === 'https:') uptime = configured; } catch { /* Invalid legacy settings are not exposed as links. */ }
  return <div className="space-y-6"><h1 className="admin-title">صحة المنصة</h1><p className="admin-description">أرقام مباشرة من قاعدة البيانات. السجلات التشغيلية التفصيلية متاحة لمسؤول المشروع في Supabase.</p>
    <AdminState {...state}>{state.data && <>
      <Card theme="staff"><h2 className="font-bold text-lg">حجم قاعدة البيانات</h2><p className="text-3xl font-bold mt-3" dir="ltr">{(state.data.database_bytes / 1024 / 1024).toFixed(2)} MB</p></Card>
      <section className="admin-kpis">{Object.entries(state.data.counts).map(([name, count]) => <Card theme="staff" key={name}><p dir="ltr" className="text-sm text-slate-600">{name}</p><p className="text-2xl font-bold">{count}</p></Card>)}</section>
      <Card theme="staff" className="space-y-3"><h2 className="font-bold text-lg">الأحداث التشغيلية المسجّلة</h2>
        {!state.data.recent_errors.length ? <p>لا توجد أحداث أخطاء مسجّلة في سجل التدقيق للفترة المعروضة.</p> : <ul className="divide-y">{state.data.recent_errors.map(event => <li className="py-3" key={event.id}>{event.action} — {formatAdminDate(event.at)}</li>)}</ul>}
        {!state.data.logs_available && <p className="admin-description">هذا الملخص لا يعرض سجلات Edge Functions الكاملة. افتح سجلات المشروع في Supabase عند تشخيص أخطاء التشغيل.</p>}
      </Card>
      <Card theme="staff" className="space-y-3"><h2 className="font-bold text-lg">مراقبة التوفر</h2>{uptime ? <a className="text-indigo-700 underline" href={uptime} target="_blank" rel="noopener noreferrer">فتح خدمة مراقبة التوفر</a> : <p>لم يُضبط رابط مراقبة الخدمة. يمكن إضافته من إعدادات المنصة.</p>}</Card>
    </>}</AdminState>
  </div>;
}

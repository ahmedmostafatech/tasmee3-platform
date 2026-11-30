import { useState, type FormEvent } from 'react';
import { Button, Card, Input } from '@/components/ui';
import { useAdminData } from '../useAdminData';
import { adminMutate } from '../api';
import type { FeatureFlag } from '../types';
import { AdminState } from '../components/AdminState';

export function SettingsPage() {
  const state = useAdminData<{ items: FeatureFlag[] }>('settings');
  return <div className="space-y-6"><h1 className="admin-title">إعدادات المنصة</h1><p className="admin-description">تُراجع الصلاحيات وتُسجّل كل تغييرات الإعدادات في الخادم.</p>
    <AdminState {...state}>{state.data && <SettingsForm key={JSON.stringify(state.data)} items={state.data.items} reload={state.reload} />}</AdminState>
  </div>;
}

function SettingsForm({ items, reload }: { items: FeatureFlag[]; reload: () => void }) {
  const flag = (key: string) => items.find(item => item.key === key);
  const [joinOpen, setJoinOpen] = useState(flag('join_open')?.enabled ?? true);
  const [micMode, setMicMode] = useState(flag('mic_mode')?.enabled ?? false);
  const [bannerEnabled, setBannerEnabled] = useState(flag('maintenance_banner')?.enabled ?? false);
  const [banner, setBanner] = useState(String(flag('maintenance_banner')?.meta.text ?? ''));
  const [retention, setRetention] = useState(String(flag('retention_days')?.meta.value ?? 365));
  const [support, setSupport] = useState(String(flag('support_contact')?.meta.text ?? ''));
  const [uptime, setUptime] = useState(String(flag('uptime_monitor')?.meta.url ?? ''));
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [saved, setSaved] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError(''); setSaved(false);
    try {
      if (uptime && new URL(uptime).protocol !== 'https:') throw new Error('رابط مراقبة الخدمة يجب أن يبدأ بـ https://');
      await adminMutate('save_settings', null, { flags: [
        { key: 'join_open', enabled: joinOpen, meta: {} },
        { key: 'mic_mode', enabled: micMode, meta: {} },
        { key: 'maintenance_banner', enabled: bannerEnabled, meta: { text: banner.trim() } },
        { key: 'retention_days', enabled: true, meta: { value: Number(retention) } },
        { key: 'support_contact', enabled: !!support.trim(), meta: { text: support.trim() } },
        { key: 'uptime_monitor', enabled: !!uptime, meta: { url: uptime.trim() } },
      ] });
      setSaved(true);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذّر حفظ الإعدادات'); }
    finally { setBusy(false); }
  };
  return <Card theme="staff"><form className="admin-form-grid max-w-2xl" onSubmit={event => { void submit(event); }}>
    <label className="!flex flex-row items-center gap-3"><input type="checkbox" checked={joinOpen} onChange={event => setJoinOpen(event.target.checked)} disabled={busy} className="h-5 w-5" />السماح بدخول الطلاب على مستوى المنصة</label>
    <p className="admin-description">إغلاق الدخول يمنع تسجيل دخول جديد، ولا يمحو النتائج أو يغيّر إعدادات الفصول.</p>
    <label className="!flex flex-row items-center gap-3"><input type="checkbox" checked={micMode} onChange={event => setMicMode(event.target.checked)} disabled={busy} className="h-5 w-5" />إتاحة وضع الميكروفون المحلي في المتصفحات المدعومة</label>
    <label className="!flex flex-row items-center gap-3"><input type="checkbox" checked={bannerEnabled} onChange={event => setBannerEnabled(event.target.checked)} disabled={busy} className="h-5 w-5" />عرض تنبيه الصيانة للمعلّمين</label>
    <label>نص تنبيه الصيانة<Input theme="staff" maxLength={300} value={banner} onChange={event => setBanner(event.target.value)} required={bannerEnabled} disabled={busy} /></label>
    <label>الاحتفاظ بنتائج الفصول المؤرشفة بالأيام<Input theme="staff" type="number" min={30} max={3650} step={1} required value={retention} onChange={event => setRetention(event.target.value)} disabled={busy} /></label>
    <p className="admin-description">لا تُمحى نتائج الفصول النشطة. تنفيذ الحذف المجدول يحتاج توفر pg_cron؛ راجع صفحة صحة المنصة وتقرير النشر.</p>
    <label>نص التواصل مع الدعم للمعلّمين<Input theme="staff" maxLength={300} value={support} onChange={event => setSupport(event.target.value)} disabled={busy} /></label>
    <label>رابط مراقبة الخدمة HTTPS<Input theme="staff" type="url" dir="ltr" value={uptime} maxLength={500} onChange={event => setUptime(event.target.value)} disabled={busy} /></label>
    {error && <p role="alert" className="text-rose-800">{error}</p>}{saved && <p role="status" className="text-emerald-800">تم حفظ الإعدادات وتسجيل التغيير.</p>}
    <div className="flex gap-3"><Button theme="staff" disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ الإعدادات'}</Button><Button type="button" theme="staff" variant="outline" disabled={busy} onClick={reload}>إعادة تحميل</Button></div>
  </form></Card>;
}

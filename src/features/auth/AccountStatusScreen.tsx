import { useState } from 'react';
import { useAuth } from './useAuth';
import { Button, Card } from '@/components/ui';

export function AccountStatusScreen({ pending = false }: { pending?: boolean }) {
  const { refreshProfile, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    try { await refreshProfile(); } finally { setBusy(false); }
  };
  return <main dir="rtl" className="min-h-screen bg-staff-bg p-6 flex items-center justify-center font-staff">
    <Card theme="staff" className="max-w-lg space-y-5">
      <h1 className="text-2xl font-bold">{pending ? 'حسابك محتاج تحديث بيانات الدخول' : 'تعذّر التحقق من حالة الحساب'}</h1>
      <p className="text-slate-600">{pending
        ? 'لو حسابك اتعمل بالطريقة القديمة، اطلب من مسؤول المنصة تعيين كلمة مرور من صفحة المعلّمين. بعدها تقدر تدخل مباشرة.'
        : 'تحقق من الاتصال ثم أعد المحاولة. لن نفتح بيانات المدرسة قبل التحقق من حسابك.'}</p>
      <div className="flex flex-wrap gap-3">
        <Button theme="staff" disabled={busy} onClick={() => { void refresh(); }}>{busy ? 'جاري التحقق…' : 'تحديث حالة الحساب'}</Button>
        <Button theme="staff" variant="outline" onClick={() => { void signOut(); }}>تسجيل الخروج</Button>
      </div>
    </Card>
  </main>;
}

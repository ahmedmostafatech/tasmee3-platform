import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/features/auth';
import { Button, Card, Input } from '@/components/ui';
import { mfaErrorMessage } from '../mfaErrors';

interface Enrollment { factorId: string; qrCode: string; secret: string }

export function AdminMfaGate({ children }: { children: ReactNode }) {
  const { session, signOut } = useAuth();
  const [level, setLevel] = useState<'loading' | 'aal1' | 'aal2'>('loading');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError(''); setLevel('loading');
    const check = async () => {
      if (!supabase) return;
      const { data, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError) throw assuranceError;
      if (!active) return;
      if (data.currentLevel === 'aal2') { setLevel('aal2'); return; }
      const factors = await supabase.auth.mfa.listFactors();
      if (factors.error) throw factors.error;
      if (!active) return;
      setFactorId(factors.data.totp.find(factor => factor.status === 'verified')?.id ?? null);
      setLevel('aal1');
    };
    void check().catch(() => { if (active) { setError('تعذّر فحص التحقق بخطوتين. تأكد من تفعيل TOTP في إعدادات Supabase ثم أعد المحاولة.'); setLevel('aal1'); } });
    return () => { active = false; };
  }, [session?.access_token, retry]);

  const enroll = async () => {
    if (!supabase) return;
    setBusy(true); setError('');
    try {
      const factors = await supabase.auth.mfa.listFactors();
      if (factors.error) throw factors.error;
      for (const factor of factors.data.all.filter(item => item.factor_type === 'totp' && item.status === 'unverified')) {
        const removed = await supabase.auth.mfa.unenroll({ factorId: factor.id });
        if (removed.error) throw removed.error;
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Tasmee3 administrator' });
      if (enrollError) throw enrollError;
      setEnrollment({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
      setFactorId(data.id);
    } catch { setError('تعذّر بدء الإعداد. فعّل التسجيل والتحقق لـ TOTP في Supabase. إذا كان هناك إعداد سابق غير مكتمل احذفه من عوامل حسابك أولًا.'); }
    finally { setBusy(false); }
  };
  const verify = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !factorId || busy) return;
    setBusy(true); setError('');
    try {
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      if (verifyError) throw verifyError;
      const { data, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError) throw assuranceError;
      if (data.currentLevel !== 'aal2') throw new Error('Session assurance was not upgraded');
      setCode(''); setEnrollment(null); setLevel('aal2');
    } catch (reason) { setCode(''); setError(mfaErrorMessage(reason)); }
    finally { setBusy(false); }
  };
  if (level === 'aal2') return <>{children}</>;
  return <main dir="rtl" data-theme="staff" className="min-h-screen bg-staff-bg font-staff p-6 flex items-center justify-center">
    <Card theme="staff" className="w-full max-w-lg space-y-5">
      <h1 className="text-2xl font-bold">تأمين حساب الإدارة</h1>
      <p className="text-slate-600">لوحة الإدارة تحتاج رمزًا من تطبيق المصادقة بعد كلمة المرور.</p>
      {level === 'loading' ? <p role="status">جاري التحقق من الجلسة…</p> : <>
        {!factorId && <Button theme="staff" disabled={busy || !!error} onClick={() => { void enroll(); }}>إعداد تطبيق المصادقة</Button>}
        {enrollment && <div className="space-y-3">
          <p>امسح الرمز بتطبيق المصادقة، أو أضف مفتاح الإعداد يدويًا. لا تشارك المفتاح مع أي شخص.</p>
          <img className="mx-auto h-56 w-56" alt="رمز إعداد تطبيق المصادقة" src={enrollment.qrCode.startsWith('data:') ? enrollment.qrCode : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(enrollment.qrCode)}`} />
          <details><summary className="cursor-pointer">إظهار مفتاح الإعداد اليدوي</summary><p className="break-all select-all rounded bg-slate-100 p-3" dir="ltr">{enrollment.secret}</p></details>
        </div>}
        {factorId && <form className="space-y-3" onSubmit={event => { void verify(event); }}>
          <label className="block" htmlFor="admin-totp">رمز تطبيق المصادقة</label>
          <Input id="admin-totp" theme="staff" dir="ltr" inputMode="numeric" autoComplete="one-time-code" value={code}
            onChange={event => setCode(event.target.value.replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632))
              .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776)).replace(/\D/g, '').slice(0, 6))} pattern="[0-9]{6}" required maxLength={6} disabled={busy} />
          <Button theme="staff" disabled={busy || code.length !== 6}>{busy ? 'جاري التحقق…' : 'تأكيد ودخول الإدارة'}</Button>
        </form>}
      </>}
      {error && <div role="alert" className="space-y-3 text-rose-800"><p>{error}</p><Button theme="staff" variant="outline" onClick={() => setRetry(value => value + 1)}>إعادة الفحص</Button></div>}
      <Button theme="staff" variant="ghost" onClick={() => { void signOut(); }}>تسجيل الخروج</Button>
    </Card>
  </main>;
}

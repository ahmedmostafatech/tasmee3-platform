import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Volume2 } from 'lucide-react';
import { useAuth } from '@/features/auth';
import { supabase } from '@/lib/supabase';
import { studentText } from '@/i18n/student';
import { avatarLabel, studentAuth, type RosterStudent } from '../api';
import { speak } from '@/features/play/audio';

const validClassCode = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/;

export function StudentLoginPage() {
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [savedClass] = useState(() => {
    try { return localStorage.getItem('tasmee3-class-link') ?? ''; } catch { return ''; }
  });
  const classCode = (searchParams.get('classCode') ?? savedClass).toUpperCase();
  const [roster, setRoster] = useState<RosterStudent[] | null>(null);
  const [student, setStudent] = useState<RosterStudent | null>(null);
  const [secret, setSecret] = useState('');
  const [error, setError] = useState('');
  const [audioError, setAudioError] = useState('');
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const inFlight = useRef(false);
  const t = studentText.ar;
  const instruction = student ? t.pin : roster ? t.chooseStudent : t.openClass;

  useEffect(() => {
    if (!validClassCode.test(classCode)) return;
    let cancelled = false;
    setRoster(null); setStudent(null); setSecret('');
    setLoadingRoster(true);
    setError('');
    try { localStorage.setItem('tasmee3-class-link', classCode); } catch { /* Public class link only. */ }
    studentAuth<{ students: RosterStudent[] }>(classCode)
      .then(result => {
        if (cancelled) return;
        if (!result.students.length) setError('الفصل مش متاح دلوقتي. اطلب رابط الفصل من المدرّس.');
        else setRoster(result.students);
      })
      .catch(() => { if (!cancelled) setError('مش قادرين نفتح الفصل. راجع الاتصال وحاول تاني.'); })
      .finally(() => { if (!cancelled) setLoadingRoster(false); });
    return () => { cancelled = true; };
  }, [classCode, retry]);

  if (user && role === 'student') return <Navigate to="/student" replace />;

  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (inFlight.current || !student || !/^\d{4}$/.test(secret)) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const tokens = await studentAuth<{ access_token: string; refresh_token: string }>(classCode, {
        studentId: student.id, secret: secret.trim(),
      });
      const { error: authError } = await supabase!.auth.setSession(tokens);
      if (authError) throw authError;
      const { data: { session } } = await supabase!.auth.getSession();
      try { sessionStorage.setItem(`tasmee3-activity:${session!.user.id}`, String(Date.now())); } catch { /* Memory fallback. */ }
      navigate('/student', { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t.error);
      setSecret('');
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  };

  return <main className="student-login">
    <Link className="kid-button kid-quiet" to="/">الرئيسية</Link>
    <h1>{instruction}</h1>
    <button className="kid-button kid-quiet" aria-label="اسمع التعليمات" onClick={() => {
      setAudioError('');
      void speak(instruction).catch(reason => setAudioError(reason instanceof Error ? reason.message : 'تعذر تشغيل الصوت.'));
    }}>
      <Volume2 aria-hidden="true" /> اسمع التعليمات
    </button>
    {audioError && <p role="status" className="gentle-message">{audioError}</p>}

    {!validClassCode.test(classCode) ? <div className="kid-card">
      <p>{t.openClassHelp}</p>
      <Link className="kid-button" to="/">الرجوع للرئيسية</Link>
    </div> : loadingRoster ? <p role="status">{t.loadingClass}</p> : !roster ? <div className="kid-card">
      <p role={error ? 'alert' : 'status'} className={error ? 'gentle-message' : ''}>{error || t.loadingClass}</p>
      {error && <button className="kid-button" onClick={() => setRetry(value => value + 1)}>{t.retry}</button>}
    </div> : !student ? <div className="student-roster">
      {roster.map(item => <button key={item.id} className="kid-card student-name" onClick={() => { setStudent(item); setError(''); }}>
        <span>{item.name}</span><span className="student-avatar-label">{avatarLabel[item.avatar] ?? ''}</span>
      </button>)}
    </div> : <form className="kid-card" onSubmit={event => { void signIn(event); }}>
      <p>{student.name} <span className="student-avatar-label">{avatarLabel[student.avatar] ?? ''}</span></p>
      <label htmlFor="student-pin">{t.pin}</label>
      <input id="student-pin" className="play-answer" type="password" inputMode="numeric" dir="ltr"
        autoComplete="off" minLength={4} maxLength={4} pattern="[0-9]{4}" value={secret} onChange={event => setSecret(event.target.value
          .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632))
          .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776)).replace(/[^0-9]/g, ''))} required disabled={busy} />
      <button className="kid-button" disabled={busy || !/^\d{4}$/.test(secret)}>{busy ? 'لحظة…' : t.continue}</button>
    </form>}

    {error && roster && student && <p role="alert" className="gentle-message">{error}</p>}
    {busy && <p role="status">لحظة واحدة…</p>}
    {roster && student && <button className="kid-button kid-quiet" disabled={busy} onClick={() => {
      setStudent(null); setSecret(''); setError('');
    }}>اختار اسم تاني</button>}
  </main>;
}

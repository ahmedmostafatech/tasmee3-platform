import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { supabase } from '@/lib/supabase';
import { studentText } from '@/i18n/student';
import { avatarEmoji, picturePalette, studentAuth, type RosterStudent } from '../api';
import { speak } from '@/features/play/audio';

export function StudentLoginPage() {
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const [classCode, setClassCode] = useState('');
  const [roster, setRoster] = useState<RosterStudent[] | null>(null);
  const [student, setStudent] = useState<RosterStudent | null>(null);
  const [pictures, setPictures] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const t = studentText.ar;
  const instruction = student ? t.password : roster ? t.chooseStudent : t.classCode;
  if (user && role === 'student') return <Navigate to="/student" replace />;

  const findClass = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError(false);
    try {
      const result = await studentAuth<{ students: RosterStudent[] }>(classCode);
      if (!result.students.length) { setError(true); return; }
      setRoster(result.students);
    } catch { setError(true); }
    finally { setBusy(false); inFlight.current = false; }
  };
  const choosePicture = async (picture: string) => {
    if (inFlight.current || !student) return;
    const next = [...pictures, picture];
    setPictures(next); setError(false);
    if (next.length !== 3) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const tokens = await studentAuth<{ access_token: string; refresh_token: string }>(classCode, {
        studentId: student.id, secret: next.join(''),
      });
      const { error: authError } = await supabase!.auth.setSession(tokens);
      if (authError) throw authError;
      // Expired idle markers belong to the previous visit, not the new session.
      const { data: { session } } = await supabase!.auth.getSession();
      try { sessionStorage.setItem(`tasmee3-activity:${session!.user.id}`, String(Date.now())); } catch { /* Memory fallback. */ }
      navigate('/student', { replace: true });
    } catch { setError(true); setPictures([]); }
    finally { setBusy(false); inFlight.current = false; }
  };
  return <main className="student-login">
    <Link className="kid-button kid-quiet" to="/">الرئيسية</Link>
    <div className="student-mascot" aria-hidden="true">🦉</div>
    <h1>{instruction}</h1>
    <button className="kid-button kid-quiet" aria-label="اسمع التعليمات" onClick={() => speak(instruction)}>🔊 اسمعني</button>
    {!roster ? <form onSubmit={event => { event.preventDefault(); void findClass(); }} className="kid-card">
      <label htmlFor="class-code">كود الفصل</label>
      <input id="class-code" className="class-code" value={classCode} dir="ltr" autoCapitalize="characters"
        autoComplete="off" spellCheck={false} maxLength={6} pattern="[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}"
        onChange={event => setClassCode(event.target.value.toUpperCase().replace(/[^23456789ABCDEFGHJKLMNPQRSTUVWXYZ]/g, ''))} required />
      <button className="kid-button" disabled={classCode.length !== 6 || busy}>{busy ? 'لحظة…' : t.continue}</button>
    </form> : !student ? <div className="student-roster">
      {roster.map(item => <button key={item.id} className="kid-card student-avatar" onClick={() => setStudent(item)}>
        <span aria-hidden="true">{avatarEmoji[item.avatar] ?? '🦉'}</span><span>{item.name}</span>
      </button>)}
    </div> : <div className="kid-card">
      <p>{avatarEmoji[student.avatar] ?? '🦉'} {student.name}</p>
      <div className="password-slots" aria-label={`اخترت ${pictures.length} من 3 صور`} aria-live="polite" dir="ltr">
        {[0, 1, 2].map(index => <span key={index} aria-hidden="true">{pictures[index] ? '●' : '○'}</span>)}
      </div>
      <div className="picture-pad">{picturePalette.map(picture => <button key={picture} className="kid-button kid-quiet picture-key"
        disabled={busy} onClick={() => { void choosePicture(picture); }} aria-label={`صورة ${picture}`}>{picture}</button>)}</div>
      <button className="kid-button kid-quiet" disabled={busy} onClick={() => setPictures([])}>امسح الصور</button>
    </div>}
    {error && <p role="alert" className="gentle-message">{t.error}</p>}
    {busy && <p role="status">لحظة واحدة…</p>}
    {roster && <button className="kid-button kid-quiet" disabled={busy} onClick={() => {
      if (student) setStudent(null); else setRoster(null);
      setPictures([]); setError(false);
    }}>ارجع خطوة</button>}
  </main>;
}

import { lazy, Suspense, useEffect } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { StudentProvider } from './StudentProvider';
import { useStudent } from './StudentContext';
import { StudentLoginPage } from './pages/StudentLoginPage';
import { StudentHomePage } from './pages/StudentHomePage';
import { studentText } from '@/i18n/student';
import { clearStudentCache } from './storage';
import './student.css';

const PlayPage = lazy(() => import('../play/PlayPage'));

function StudentGate() {
  const { user, role, profile, isLoading } = useAuth();
  if (isLoading) return <p role="status">لحظة واحدة يا بطل…</p>;
  if (!user) return <Navigate to="/student/login" replace />;
  if (role !== 'student') return <Navigate to={role === 'super_admin' ? '/admin' : '/login'} replace />;
  if (profile?.status !== 'active') return <Navigate to="/suspended" replace />;
  return <StudentProvider key={user.id}><StudentShell /></StudentProvider>;
}

function StudentShell() {
  const { user, signOut } = useAuth();
  const { loading, error, refresh, pending, syncError, sync, muted, toggleMute } = useStudent();
  const navigate = useNavigate();
  const logout = async () => {
    await clearStudentCache(user!.id).catch(() => undefined);
    await signOut();
    navigate('/student/login', { replace: true });
  };
  return <>
    <header className="student-header">
      <Link className="kid-button kid-quiet" to="/student">🦉 دروسي</Link>
      <div className="kid-actions">
        <button className="kid-button kid-quiet" onClick={toggleMute} aria-pressed={muted} aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}>{muted ? '🔇' : '🔊'}</button>
        <button className="kid-button kid-quiet" onClick={() => { void logout(); }}>خروج</button>
      </div>
    </header>
    {loading ? <p role="status">لحظة واحدة يا بطل…</p> : error ? <div role="alert" className="kid-card">
      <p>مش قادرين نجيب دروسك دلوقتي</p><button className="kid-button" onClick={() => { void refresh(); }}>جرّب تاني</button>
    </div> : <Suspense fallback={<p role="status">بنجهّز اللعبة…</p>}><Outlet /></Suspense>}
    <p role="status" className="student-sync">{pending || syncError ? studentText.ar.pending : studentText.ar.saved}
      {syncError && <button className="kid-button kid-quiet" onClick={() => { void sync(); }}>جرّب المزامنة تاني</button>}
    </p>
  </>;
}

export default function StudentRoutes() {
  useEffect(() => {
    const previous = document.documentElement.dataset.theme;
    document.documentElement.dataset.theme = 'kid';
    return () => { document.documentElement.dataset.theme = previous; };
  }, []);
  return <div className="student-app" dir="rtl" data-theme="kid">
    <Routes>
      <Route path="login" element={<StudentLoginPage />} />
      <Route element={<StudentGate />}>
        <Route index element={<StudentHomePage />} />
        <Route path="play/:assignmentId" element={<PlayPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/student" replace />} />
    </Routes>
  </div>;
}

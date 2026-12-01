import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/features/auth';
import { getDashboard, sendAttempt } from './api';
import { attemptStore, clearStudentCache, syncAttempts } from './storage';
import { StudentContext } from './StudentContext';
import type { Attempt, StudentDashboard } from './types';
import { stopAudio } from '../play/audio';
import { watchStudentIdle } from './idle';
import { withSavedAttempt } from '../practice/difficultWords';

export function StudentProvider({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const userId = user!.id;
  const [dashboard, setDashboard] = useState<StudentDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(0);
  const [syncError, setSyncError] = useState(false);
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem('tasmee3-muted') === 'true'; } catch { return false; }
  });
  const syncing = useRef(false);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    setError(false);
    setLoading(true);
    try {
      const data = await getDashboard(userId);
      const queued = await attemptStore.list().catch(() => [] as Attempt[]);
      const optimistic = queued.filter(attempt => attempt.userId === userId)
        .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')).map(attempt => ({
        assignment_id: attempt.assignmentId, word_id: attempt.wordId, correct: attempt.correct,
        mistakes: attempt.mistakes, hints: attempt.hints, created_at: attempt.createdAt ?? new Date().toISOString(),
      }));
      if (alive.current) setDashboard(optimistic.reduce(withSavedAttempt, data));
    } catch { if (alive.current) setError(true); }
    finally { if (alive.current) setLoading(false); }
  }, [userId]);

  const sync = useCallback(async () => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      const queued = (await attemptStore.list()).filter(attempt => attempt.userId === userId);
      if (alive.current) setPending(queued.length);
      if (navigator.onLine) await syncAttempts(userId, sendAttempt);
      if (alive.current) {
        setPending((await attemptStore.list()).filter(attempt => attempt.userId === userId).length);
        setSyncError(false);
      }
    } catch { if (alive.current) setSyncError(true); }
    finally { syncing.current = false; }
  }, [userId]);

  const save = async (attempt: Attempt) => {
    if (attempt.userId !== userId) throw new Error('Session changed');
    const createdAt = attempt.createdAt ?? new Date().toISOString();
    await attemptStore.put({ ...attempt, createdAt });
    setPending(count => count + 1);
    setDashboard(current => current ? withSavedAttempt(current, { assignment_id: attempt.assignmentId, word_id: attempt.wordId,
        correct: attempt.correct, mistakes: attempt.mistakes, hints: attempt.hints,
        created_at: createdAt }) : current);
    void sync();
  };

  useEffect(() => {
    alive.current = true;
    void refresh();
    void sync();
    const retry = window.setInterval(() => { void sync(); }, 15000);
    const reconnect = () => { void sync(); };
    window.addEventListener('online', reconnect);
    return () => { alive.current = false; clearInterval(retry); window.removeEventListener('online', reconnect); };
  }, [refresh, sync]);

  useEffect(() => {
    const stopWatching = watchStudentIdle(userId, () => {
      stopAudio();
      void clearStudentCache(userId).catch(() => undefined);
      void signOut();
    });
    return () => {
      stopWatching();
      stopAudio();
    };
  }, [userId, signOut]);

  const toggleMute = () => setMuted(value => {
    const next = !value;
    if (next) stopAudio();
    try { localStorage.setItem('tasmee3-muted', String(next)); } catch { /* Memory fallback. */ }
    return next;
  });

  return <StudentContext.Provider value={{ dashboard, loading, error, pending, syncError, muted, toggleMute, refresh, sync, save }}>
    {children}
  </StudentContext.Provider>;
}

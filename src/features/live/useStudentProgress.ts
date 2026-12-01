import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { StudentProgressSnapshot } from './progress';

const HEARTBEAT_MS = 15_000;

export function useStudentProgress(assignmentId: string, sessionId: string): {
  report: (snapshot: StudentProgressSnapshot) => void;
  error: boolean;
} {
  const transport = useMemo(() => ({
    assignmentId,
    sessionId,
    latest: null as StudentProgressSnapshot | null,
    sending: false,
    dirty: false,
    mounted: true,
  }), [assignmentId, sessionId]);
  const [error, setError] = useState(false);

  const sendLatest = useCallback(async () => {
    if (!supabase || !transport.latest || !assignmentId || !sessionId) return;
    if (transport.sending) {
      transport.dirty = true;
      return;
    }
    transport.sending = true;
    try {
      do {
        transport.dirty = false;
        const snapshot: StudentProgressSnapshot | null = transport.latest;
        if (!snapshot) break;
        const { error: reportError } = await supabase.rpc('report_practice_progress', {
          p_assignment_id: assignmentId,
          p_word_id: snapshot.wordId,
          p_session_id: sessionId,
          p_word_index: snapshot.wordIndex,
          p_total_words: snapshot.totalWords,
          p_completed_words: snapshot.completedWords,
          p_status: snapshot.status,
          p_hints_used: snapshot.hintsUsed,
          p_help_counts: snapshot.helpCounts,
          p_mistakes: snapshot.mistakes,
        });
        if (transport.mounted) setError(!!reportError);
        if (transport.latest !== snapshot) transport.dirty = true;
      } while (transport.dirty);
    } catch {
      if (transport.mounted) setError(true);
    } finally {
      transport.sending = false;
      if (transport.dirty) void sendLatest();
    }
  }, [assignmentId, sessionId, transport]);

  const report = useCallback((snapshot: StudentProgressSnapshot) => {
    transport.latest = snapshot;
    transport.dirty = true;
    void sendLatest();
  }, [sendLatest, transport]);

  useEffect(() => {
    transport.mounted = true;
    const heartbeat = window.setInterval(() => {
      if (transport.latest && transport.latest.status !== 'completed' && transport.latest.status !== 'left') void sendLatest();
    }, HEARTBEAT_MS);
    return () => {
      transport.mounted = false;
      window.clearInterval(heartbeat);
      const snapshot = transport.latest;
      if (!snapshot || snapshot.status === 'completed') return;
      transport.latest = { ...snapshot, status: 'left' };
      transport.dirty = true;
      void sendLatest();
    };
  }, [assignmentId, sendLatest, sessionId, transport]);

  return { report, error };
}

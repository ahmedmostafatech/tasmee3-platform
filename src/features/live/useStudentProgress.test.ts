import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { StudentProgressSnapshot } from './progress';
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc } }));
import { useStudentProgress } from './useStudentProgress';

const snapshot: StudentProgressSnapshot = {
  wordId: 'word', wordIndex: 0, totalWords: 3, completedWords: 0, status: 'answering',
  hintsUsed: 0, helpCounts: { letter_hint: 0, listen: 0, slow_listen: 0, microphone: 0 }, mistakes: 0,
};
beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue({ error: null }); vi.useFakeTimers(); });
afterEach(() => vi.useRealTimers());

it('reports helps, repeats the latest snapshot, and never sends a typed answer', async () => {
  const { result, unmount } = renderHook(() => useStudentProgress('assignment', 'session'));
  await act(async () => result.current.report(snapshot));
  await act(async () => result.current.report({ ...snapshot, hintsUsed: 1, helpCounts: { ...snapshot.helpCounts, letter_hint: 1 } }));
  await act(async () => { vi.advanceTimersByTime(15_000); });
  expect(rpc).toHaveBeenCalledTimes(3);
  expect(rpc.mock.lastCall?.[1]).toMatchObject({ p_session_id: 'session', p_assignment_id: 'assignment', p_hints_used: 1, p_help_counts: { letter_hint: 1 } });
  expect(rpc.mock.lastCall?.[1]).not.toHaveProperty('p_typed');
  await act(async () => unmount());
  expect(rpc.mock.lastCall?.[1]).toMatchObject({ p_status: 'left' });
});

it('serializes changes while a request is pending and preserves a completed session on cleanup', async () => {
  let finish: (value: { error: null }) => void = () => undefined;
  rpc.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const { result, unmount } = renderHook(() => useStudentProgress('assignment', 'session'));
  act(() => result.current.report(snapshot));
  act(() => result.current.report({ ...snapshot, completedWords: 3, status: 'completed' }));
  expect(rpc).toHaveBeenCalledTimes(1);
  await act(async () => finish({ error: null }));
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(rpc.mock.lastCall?.[1]).toMatchObject({ p_status: 'completed', p_completed_words: 3 });
  await act(async () => { vi.advanceTimersByTime(30_000); });
  expect(rpc).toHaveBeenCalledTimes(2);
  await act(async () => unmount());
  expect(rpc).toHaveBeenCalledTimes(2);
});

it('exposes reporting errors and recovers on the next successful heartbeat', async () => {
  rpc.mockResolvedValueOnce({ error: { code: 'PGRST202' } });
  const { result, unmount } = renderHook(() => useStudentProgress('assignment', 'session'));
  await act(async () => result.current.report(snapshot));
  expect(result.current.error).toBe(true);
  await act(async () => { vi.advanceTimersByTime(15_000); });
  expect(result.current.error).toBe(false);
  await act(async () => unmount());
});

it('keeps separate snapshots when replay creates a new session in the same component', async () => {
  const { result, rerender, unmount } = renderHook(({ session }) => useStudentProgress('assignment', session), { initialProps: { session: 'first' } });
  await act(async () => result.current.report(snapshot));
  await act(async () => rerender({ session: 'replay' }));
  await act(async () => result.current.report({ ...snapshot, wordId: 'new-word' }));
  const previousExit = rpc.mock.calls.find(([, args]) => args.p_session_id === 'first' && args.p_status === 'left');
  expect(previousExit).toBeDefined();
  expect(rpc.mock.lastCall?.[1]).toMatchObject({ p_session_id: 'replay', p_word_id: 'new-word', p_status: 'answering' });
  await act(async () => unmount());
});

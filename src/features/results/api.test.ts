import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ClassResults, ResultAttempt } from './types';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc } }));
import { loadClassResults, MAX_DETAIL_ATTEMPTS } from './api';

const attempt: ResultAttempt = { id: 1, student_id: 'student', word_id: 'word', assignment_id: 'assignment', mode: 'exam', typed: 'cat', correct: true, mistakes: 0, hints: 0, ms: 500, created_at: '2026-11-30T08:00:00Z' };
const response = (attempts: ResultAttempt[], total: number): ClassResults => ({
  class: { id: 'class', name: 'Class' }, students: [], words: [], attempts, total_attempts: total,
  truncated: true, summary: { attempts: total, participants: 1, correct: total, total_ms: total * 500 },
});
beforeEach(() => { rpc.mockReset(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-30T12:00:00Z')); });
afterEach(() => vi.useRealTimers());

it('fetches all offset pages using a fixed read horizon and authoritative full summary', async () => {
  rpc.mockResolvedValueOnce({ data: response(Array.from({ length: 1000 }, (_, id) => ({ ...attempt, id })), 1001), error: null })
    .mockResolvedValueOnce({ data: response([{ ...attempt, id: 1000 }], 1001), error: null });
  const results = await loadClassResults('class', '2026-11-01', '2026-11-30');
  expect(results.attempts).toHaveLength(1001);
  expect(results.truncated).toBe(false);
  expect(results.summary.attempts).toBe(1001);
  expect(rpc.mock.calls[0][1]).toMatchObject({ p_offset: 0, p_to: '2026-11-30T12:00:00.000Z' });
  expect(rpc.mock.calls[1][1]).toMatchObject({ p_offset: 1000, p_to: '2026-11-30T12:00:00.000Z' });
});

it('caps detailed data explicitly while retaining complete aggregate counts', async () => {
  rpc.mockImplementation(async (_name: string, parameters: { p_offset: number }) => ({
    data: response(Array.from({ length: 1000 }, (_, index) => ({ ...attempt, id: parameters.p_offset + index })), 25000), error: null,
  }));
  const results = await loadClassResults('class', '2026-11-01', '2026-11-30');
  expect(results.attempts).toHaveLength(MAX_DETAIL_ATTEMPTS);
  expect(results.truncated).toBe(true);
  expect(results.summary.attempts).toBe(25000);
  expect(rpc).toHaveBeenCalledTimes(20);
});

it('rejects permission errors and never returns a misleading partial result', async () => {
  rpc.mockResolvedValueOnce({ data: response([{ ...attempt }], 2), error: null })
    .mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'Forbidden' } });
  await expect(loadClassResults('class', '2026-11-01', '2026-11-30')).rejects.toThrow('تعذر تحميل النتائج');
});

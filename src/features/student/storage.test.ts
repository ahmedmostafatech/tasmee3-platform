import { describe, expect, it, vi } from 'vitest';
import { syncAttempts, type AttemptStore } from './storage';
import type { Attempt } from './types';

const first: Attempt = { id: 'delivery-one', userId: 'student-one', wordId: 'word', assignmentId: 'assignment', mode: 'guided', typed: 'cat', correct: true, mistakes: 0, hints: 0, ms: 100 };
function memoryStore(items: Attempt[]): AttemptStore {
  const pending = [...items];
  return { put: async attempt => { pending.push(attempt); }, list: async () => [...pending],
    remove: async id => { pending.splice(pending.findIndex(attempt => attempt.id === id), 1); } };
}
describe('offline delivery', () => {
  it('delivers chronological answers rather than UUID key order so latest-word results stay correct', async () => {
    const older = { ...first, id: 'z-older', correct: false, mistakes: 1, createdAt: '2026-01-01T10:00:00Z' };
    const newer = { ...first, id: 'a-newer', createdAt: '2026-01-01T10:01:00Z' };
    const store = memoryStore([newer, older]);
    const send = vi.fn().mockResolvedValue(undefined);
    await syncAttempts(first.userId, send, store);
    expect(send.mock.calls.map(([attempt]) => attempt.id)).toEqual(['z-older', 'a-newer']);
  });

  it('keeps failed work and delivers it after reconnect with the same id', async () => {
    const store = memoryStore([first]);
    await expect(syncAttempts(first.userId, async () => { throw new Error('offline'); }, store)).rejects.toThrow('offline');
    expect(await store.list()).toEqual([first]);
    const send = vi.fn().mockResolvedValue(undefined);
    expect(await syncAttempts(first.userId, send, store)).toBe(1);
    expect(send).toHaveBeenCalledWith(first);
    expect(await store.list()).toEqual([]);
  });
  it('never submits another student’s pending attempt under this session', async () => {
    const second = { ...first, id: 'delivery-two', userId: 'student-two' };
    const store = memoryStore([first, second]);
    await syncAttempts(first.userId, async () => undefined, store);
    expect(await store.list()).toEqual([second]);
  });
  it('does not resend acknowledged work after a partial batch failure', async () => {
    const second = { ...first, id: 'delivery-two' };
    const store = memoryStore([first, second]);
    const send = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('offline'));
    await expect(syncAttempts(first.userId, send, store)).rejects.toThrow();
    expect(await store.list()).toEqual([second]);
  });
  it('does not let one revoked assignment block other pending work', async () => {
    const second = { ...first, id: 'delivery-two', assignmentId: 'another-assignment' };
    const store = memoryStore([first, second]);
    const send = vi.fn().mockRejectedValueOnce(new Error('assignment unavailable')).mockResolvedValueOnce(undefined);
    await expect(syncAttempts(first.userId, send, store)).rejects.toThrow('assignment unavailable');
    expect(await store.list()).toEqual([first]);
    expect(send).toHaveBeenCalledTimes(2);
  });
  it('holds later answers for a failed word while syncing other words, then retries in chronological order', async () => {
    const older = { ...first, id: 'z-older', correct: false, mistakes: 1, createdAt: '2026-01-01T10:00:00Z' };
    const newer = { ...first, id: 'a-newer', createdAt: '2026-01-01T10:01:00Z' };
    const otherWord = { ...first, id: 'another-word', wordId: 'other-word', createdAt: '2026-01-01T10:02:00Z' };
    const store = memoryStore([newer, otherWord, older]);
    const delivered: Attempt[] = [];
    const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockImplementation(async (attempt: Attempt) => {
      delivered.push(attempt);
    });
    await expect(syncAttempts(first.userId, send, store)).rejects.toThrow('offline');
    expect(send.mock.calls.map(([attempt]) => attempt.id)).toEqual(['z-older', 'another-word']);
    expect(await store.list()).toEqual([newer, older]);
    await expect(syncAttempts(first.userId, send, store)).resolves.toBe(2);
    expect(delivered.filter(attempt => attempt.wordId === first.wordId).map(attempt => attempt.id)).toEqual(['z-older', 'a-newer']);
    expect(delivered.at(-1)).toMatchObject({ correct: true, mistakes: 0 });
    expect(await store.list()).toEqual([]);
  });
});

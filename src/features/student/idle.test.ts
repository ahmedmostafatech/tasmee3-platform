import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { watchStudentIdle } from './idle';

let stop: (() => void) | undefined;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-30T10:00:00Z')); sessionStorage.clear(); });
afterEach(() => { stop?.(); vi.useRealTimers(); });
it('expires once at thirty minutes without activity', () => {
  const expired = vi.fn(); stop = watchStudentIdle('student', expired);
  vi.advanceTimersByTime(30 * 60000 - 1);
  expect(expired).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(expired).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new Event('pointerdown'));
  vi.advanceTimersByTime(60000);
  expect(expired).toHaveBeenCalledTimes(1);
});
it('typing restarts the inactivity window', () => {
  const expired = vi.fn(); stop = watchStudentIdle('student', expired);
  vi.advanceTimersByTime(20 * 60000);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
  vi.advanceTimersByTime(20 * 60000);
  expect(expired).not.toHaveBeenCalled();
  vi.advanceTimersByTime(10 * 60000);
  expect(expired).toHaveBeenCalledTimes(1);
});
it('checks elapsed wall time when a sleeping tab becomes visible', () => {
  const expired = vi.fn(); stop = watchStudentIdle('student', expired);
  vi.setSystemTime(new Date('2026-11-30T10:31:00Z'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(expired).toHaveBeenCalledTimes(1);
});
it('does not revive an expired session when the first interaction arrives', () => {
  const expired = vi.fn(); stop = watchStudentIdle('student', expired);
  vi.setSystemTime(new Date('2026-11-30T10:31:00Z'));
  window.dispatchEvent(new Event('pointerdown'));
  expect(expired).toHaveBeenCalledTimes(1);
  expect(sessionStorage.getItem('tasmee3-activity:student')).toBeNull();
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/lib/edgeErrors', () => ({ edgeErrorMessage: async () => 'غير مسموح بقراءة أكواد هذا الفصل' }));
import { loadStudentLoginCards } from './rosterApi';

beforeEach(() => vi.resetAllMocks());
describe('teacher saved login cards API', () => {
  it('reads stored leading-zero codes without creating or resetting credentials', async () => {
    invoke.mockResolvedValue({ data: { students: [{ id: 'student', name: 'نور', avatar: 'cat', loginPin: '0042' }] }, error: null });
    expect((await loadStudentLoginCards('class'))[0].loginPin).toBe('0042');
    expect(invoke).toHaveBeenCalledExactlyOnceWith('teacher-roster-create', { body: { classId: 'class', action: 'list_login_cards' } });
  });
  it('accepts an empty roster and explicitly unavailable legacy codes', async () => {
    invoke.mockResolvedValueOnce({ data: { students: [] }, error: null });
    expect(await loadStudentLoginCards('empty')).toEqual([]);
    invoke.mockResolvedValueOnce({ data: { students: [{ id: 'legacy', name: 'نور', avatar: 'cat', loginPin: null }] }, error: null });
    expect((await loadStudentLoginCards('legacy'))[0].loginPin).toBeNull();
  });
  it.each(['123', '12345', 'null', '****', undefined])('rejects malformed saved code %s instead of displaying it', async loginPin => {
    invoke.mockResolvedValue({ data: { students: [{ id: 'student', name: 'نور', avatar: 'cat', loginPin }] }, error: null });
    await expect(loadStudentLoginCards('class')).rejects.toThrow('تحديث');
  });
  it('propagates a denied read without retrying any mutation', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('private details') });
    await expect(loadStudentLoginCards('foreign-class')).rejects.toThrow('غير مسموح');
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});

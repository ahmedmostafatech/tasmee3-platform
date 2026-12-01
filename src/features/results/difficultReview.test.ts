import { beforeEach, expect, it, vi } from 'vitest';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc } }));
import { requestDifficultWordReview } from './difficultReview';

beforeEach(() => rpc.mockReset());

it('asks the server to select this student’s words without sending client-selected words or roles', async () => {
  rpc.mockResolvedValue({ data: { words: 3, assignments: 2 }, error: null });
  await expect(requestDifficultWordReview('student')).resolves.toEqual({ words: 3, assignments: 2 });
  expect(rpc).toHaveBeenCalledExactlyOnceWith('request_difficult_word_review', { p_student_id: 'student' });
});

it('allows an empty review and rejects permission errors without leaking server details', async () => {
  rpc.mockResolvedValueOnce({ data: { words: 0, assignments: 0 }, error: null });
  await expect(requestDifficultWordReview('student')).resolves.toEqual({ words: 0, assignments: 0 });
  rpc.mockResolvedValueOnce({ data: null, error: { message: 'private database details' } });
  await expect(requestDifficultWordReview('other')).rejects.toThrow('تعذر إرسال تدريب الكلمات الصعبة');
});

it.each([null, [], { words: -1, assignments: 1 }, { words: 1, assignments: 2 }, { words: 1, assignments: 0 }, { words: 1.5, assignments: 1 }])('rejects malformed review counts: %j', async data => {
  rpc.mockResolvedValue({ data, error: null });
  await expect(requestDifficultWordReview('student')).rejects.toThrow('استجابة التدريب غير مكتملة');
});

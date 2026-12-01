import { beforeEach, expect, it, vi } from 'vitest';
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc } }));
import { loadClassroomLive } from './api';

beforeEach(() => rpc.mockReset());

it('loads the authorized class snapshot with a class-scoped RPC', async () => {
  const snapshot = { students: [], assignments: [], progress: [] };
  rpc.mockResolvedValue({ data: snapshot, error: null });
  await expect(loadClassroomLive('class-one')).resolves.toEqual(snapshot);
  expect(rpc).toHaveBeenCalledWith('classroom_live_snapshot', { p_class_id: 'class-one' });
});

it('does not turn forbidden or malformed results into an empty classroom', async () => {
  rpc.mockResolvedValueOnce({ data: null, error: { code: '42501' } })
    .mockResolvedValueOnce({ data: { students: [], assignments: [] }, error: null });
  await expect(loadClassroomLive('other-class')).rejects.toThrow();
  await expect(loadClassroomLive('broken-class')).rejects.toThrow();
});

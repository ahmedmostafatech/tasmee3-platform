import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { getUser, from } = vi.hoisted(() => ({ getUser: vi.fn(), from: vi.fn() }));
vi.mock('https://esm.sh/@supabase/supabase-js@2.49.1', () => ({
  createClient: () => ({ auth: { getUser }, from }),
}));
let handle: (request: Request) => Promise<Response>;
beforeEach(() => {
  vi.resetAllMocks(); vi.resetModules();
  getUser.mockResolvedValue({ data: { user: { id: 'student', app_metadata: { role: 'student' }, user_metadata: { role: 'super_admin' } } }, error: null });
  vi.stubGlobal('Deno', {
    env: { get: (key: string) => key === 'SUPABASE_URL' ? 'https://test.example' : 'test-server-only-value' },
    serve: (handler: typeof handle) => { handle = handler; },
  });
});
afterEach(() => vi.unstubAllGlobals());

it.each(['admin-user-manage', 'admin-teacher-invite'])('student token cannot invoke %s even with forged user_metadata', async endpoint => {
  if (endpoint === 'admin-user-manage') await import('../admin-user-manage/index');
  else await import('../admin-teacher-invite/index');
  const response = await handle(new Request(`https://edge.example/${endpoint}`, {
    method: 'POST', headers: { Authorization: 'Bearer test-student-token' }, body: '{}',
  }));
  expect(response.status).toBe(403);
  expect(getUser).toHaveBeenCalledWith('test-student-token');
  expect(from).not.toHaveBeenCalled();
});

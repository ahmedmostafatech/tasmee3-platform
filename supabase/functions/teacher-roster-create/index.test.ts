import { beforeEach, expect, it, vi } from 'vitest';

const { admin } = vi.hoisted(() => ({ admin: { auth: { getUser: vi.fn() }, from: vi.fn() } }));
vi.mock('../_shared/auth.ts', () => ({ getAdminClient: () => admin, logAudit: vi.fn() }));
let handle: (request: Request) => Promise<Response>;
beforeEach(async () => {
  vi.resetAllMocks(); vi.resetModules();
  vi.stubGlobal('Deno', { serve: (handler: typeof handle) => { handle = handler; } });
  await import('./index');
});
it('rejects a real student token before class or roster access', async () => {
  admin.auth.getUser.mockResolvedValue({ data: { user: { id: 'student', app_metadata: { role: 'student' }, user_metadata: { role: 'teacher' } } }, error: null });
  const response = await handle(new Request('https://edge.example', { method: 'POST', headers: { Authorization: 'Bearer test-student-token' }, body: '{}' }));
  expect(response.status).toBe(403);
  expect(admin.from).not.toHaveBeenCalled();
});

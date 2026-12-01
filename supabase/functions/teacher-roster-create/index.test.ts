import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';

const { admin, logAudit, verifyAdmin } = vi.hoisted(() => ({
  admin: { auth: { getUser: vi.fn(), admin: { createUser: vi.fn(), deleteUser: vi.fn() } }, from: vi.fn(), rpc: vi.fn() },
  logAudit: vi.fn(),
  verifyAdmin: vi.fn(),
}));
vi.mock('../_shared/auth.ts', () => ({ getAdminClient: () => admin, logAudit, verifyAdmin }));
let handle: (request: Request) => Promise<Response>;
const teacherId = '11111111-1111-4111-8111-111111111111';
const classId = '22222222-2222-4222-8222-222222222222';
const studentId = '33333333-3333-4333-8333-333333333333';
const env: Record<string, string> = { STUDENT_AUTH_PEPPER: 'test-only-value-over-thirty-two-characters' };
let profile: { data: { status: string } | null; error: unknown };
let ownerId: string;
let studentClassMatches: boolean;
const updateStudent = vi.fn();
const request = (body: unknown = { classId, names: ['نور'] }) => new Request('https://edge.example/teacher-roster-create', {
  method: 'POST', headers: { Authorization: 'Bearer test-teacher-token', Origin: 'https://tasmee3-platform.vercel.app' }, body: JSON.stringify(body),
});
beforeEach(async () => {
  vi.resetAllMocks(); vi.resetModules();
  profile = { data: { status: 'active' }, error: null };
  ownerId = teacherId;
  studentClassMatches = true;
  updateStudent.mockReset();
  updateStudent.mockImplementation(() => {
    const update = {eq:vi.fn(),then:vi.fn()};
    update.eq.mockReturnValue(update);
    update.then.mockImplementation(resolve => resolve({error:null}));
    return update;
  });
  env.STUDENT_AUTH_PEPPER = 'test-only-value-over-thirty-two-characters';
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('Deno', { env: { get: (key: string) => env[key] }, serve: (handler: typeof handle) => { handle = handler; } });
  admin.auth.getUser.mockResolvedValue({ data: { user: { id: teacherId, app_metadata: { role: 'teacher' } } }, error: null });
  admin.from.mockImplementation((table: string) => {
    const chain = { select: vi.fn(), eq: vi.fn(), single: vi.fn(), insert: vi.fn(), update:updateStudent };
    chain.select.mockReturnValue(chain); chain.eq.mockReturnValue(chain); chain.insert.mockReturnValue(chain);
    chain.single.mockImplementation(async () => {
      if (table === 'profiles') return profile;
      if (table === 'classes') return { data: { id: classId, owner_id: ownerId, name: 'Class', code: 'ABC234' }, error: null };
      if (table === 'students') return {data:studentClassMatches ? {id:studentId,display_name:'نور',avatar:'cat',auth_user_id:'existing-auth'} : null,error:null};
      return { data: { id: 'new-student' }, error: null };
    });
    return chain;
  });
  admin.auth.admin.createUser.mockResolvedValue({ data: { user: { id: 'new-auth-user' } }, error: null });
  verifyAdmin.mockResolvedValue({ user: { id: teacherId }, supabase: admin });
  admin.rpc.mockResolvedValue({ data: '$2a$test-only-hash', error: null });
  await import('./index');
});
afterEach(() => vi.unstubAllGlobals());
it('rejects a real student token before class or roster access', async () => {
  admin.auth.getUser.mockResolvedValue({ data: { user: { id: 'student', app_metadata: { role: 'student' }, user_metadata: { role: 'teacher' } } }, error: null });
  const response = await handle(new Request('https://edge.example', { method: 'POST', headers: { Authorization: 'Bearer test-student-token' }, body: '{}' }));
  expect(response.status).toBe(403);
  expect(admin.from).not.toHaveBeenCalled();
});
it('identifies pending teacher approval without bypassing the active-account requirement', async () => {
  profile = { data: { status: 'pending' }, error: null };
  const response = await handle(request());
  expect(response.status).toBe(403);
  expect((await response.json()).code).toBe('staff_approval_required');
  expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
});
it('keeps suspended staff blocked', async () => {
  profile = { data: { status: 'suspended' }, error: null };
  const response = await handle(request());
  expect(response.status).toBe(403);
  expect((await response.json()).code).toBe('staff_inactive');
});
it('distinguishes a backend profile lookup failure from a forbidden account', async () => {
  profile = { data: null, error: { message: 'private database detail' } };
  const response = await handle(request());
  expect(response.status).toBe(503);
  expect((await response.json()).code).toBe('profile_unavailable');
  expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
});
it('rejects a different teacher’s class', async () => {
  ownerId = 'different-teacher';
  const response = await handle(request());
  expect(response.status).toBe(403);
  expect((await response.json()).code).toBe('class_access_denied');
});
it('creates students for an active owning teacher and audits the action', async () => {
  const response = await handle(request());
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.students).toHaveLength(1);
  expect(result.students[0].loginPin).toMatch(/^\d{4}$/);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(admin.auth.admin.createUser).toHaveBeenCalledWith(expect.objectContaining({ app_metadata: { role: 'student' }, password: expect.stringMatching(/^[a-f0-9]{64}$/) }));
  expect(admin.rpc).toHaveBeenCalledWith('hash_student_secret', expect.objectContaining({ p_secret: expect.any(String) }));
  expect(logAudit).toHaveBeenCalledWith(admin, teacherId, 'teacher', 'teacher_roster_create', 'class', classId, { count: 1 });
});
it('reports missing server configuration before creating any auth user', async () => {
  delete env.STUDENT_AUTH_PEPPER;
  const response = await handle(request());
  expect(response.status).toBe(503);
  expect((await response.json()).code).toBe('student_auth_not_configured');
  expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
});
it('does not store plaintext if secure hashing fails', async () => {
  admin.rpc.mockResolvedValue({ data: null, error: { message: 'hash unavailable' } });
  const response = await handle(request());
  expect(response.status).toBe(500);
  expect(admin.from).not.toHaveBeenCalledWith('students');
  expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith('new-auth-user');
});
it('requires verified administrator MFA before the admin ownership override', async () => {
  admin.auth.getUser.mockResolvedValue({ data: { user: { id: teacherId, app_metadata: { role: 'super_admin' } } }, error: null });
  ownerId = 'different-teacher';
  verifyAdmin.mockRejectedValue(new Response(JSON.stringify({ error: 'MFA required', code: 'mfa_required' }), {
    status: 403, headers: { 'Content-Type': 'application/json' },
  }));
  const response = await handle(request());
  expect(response.status).toBe(403);
  expect((await response.json()).code).toBe('mfa_required');
  expect(response.headers.get('access-control-allow-origin')).toBe('https://tasmee3-platform.vercel.app');
  expect(admin.from).not.toHaveBeenCalled();
  expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
});
it('allows a verified administrator to create students in another teacher’s class', async () => {
  admin.auth.getUser.mockResolvedValue({ data: { user: { id: teacherId, app_metadata: { role: 'super_admin' } } }, error: null });
  ownerId = 'different-teacher';
  expect((await handle(request())).status).toBe(200);
  expect(verifyAdmin).toHaveBeenCalledTimes(1);
});

it('replaces a student picture password with a hashed PIN without recreating their identity', async () => {
  const response = await handle(request({classId,action:'reset_pin',studentId}));
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.students[0]).toMatchObject({id:studentId,name:'نور',loginPin:expect.stringMatching(/^\d{4}$/)});
  expect(updateStudent).toHaveBeenCalledWith({secret_hash:'$2a$test-only-hash',failed_attempts:0,locked_until:null});
  expect(admin.rpc).toHaveBeenCalledWith('hash_student_secret',{p_secret:result.students[0].loginPin});
  expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  expect(logAudit).toHaveBeenCalledWith(admin,teacherId,'teacher','student_pin_reset','student',studentId,{});
  expect(response.headers.get('cache-control')).toBe('no-store');
});
it('refuses to reset a student who is not in the authorized class', async () => {
  studentClassMatches = false;
  expect((await handle(request({classId,action:'reset_pin',studentId}))).status).toBe(404);
  expect(updateStudent).not.toHaveBeenCalled();
});
it('leaves the old secret unchanged when PIN hashing fails', async () => {
  admin.rpc.mockResolvedValue({data:null,error:{message:'private hash failure'}});
  const response = await handle(request({classId,action:'reset_pin',studentId}));
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain('private');
  expect(updateStudent).not.toHaveBeenCalled();
});

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { decryptStudentPin, encryptStudentPin } from '../_shared/student-pin-vault';

const { admin, logAudit, verifyAdmin } = vi.hoisted(() => ({
  admin: { auth: { getUser: vi.fn(), admin: { createUser: vi.fn(), deleteUser: vi.fn() } }, from: vi.fn(), rpc: vi.fn() },
  logAudit: vi.fn(), verifyAdmin: vi.fn(),
}));
vi.mock('../_shared/auth.ts', () => ({ getAdminClient: () => admin, logAudit, verifyAdmin }));
let handle: (request: Request) => Promise<Response>;
const teacherId = '11111111-1111-4111-8111-111111111111';
const classId = '22222222-2222-4222-8222-222222222222';
const studentId = '33333333-3333-4333-8333-333333333333';
const pepper = 'test-only-value-over-thirty-two-characters';
const env: Record<string, string> = { STUDENT_AUTH_PEPPER: pepper };
let profile: { data: { status: string } | null; error: unknown };
let ownerId: string;
let studentClassMatches: boolean;
let cards: { id: string; name: string; avatar: string; pin_ciphertext: unknown }[];
const request = (body: unknown = { classId, names: ['نور'] }) => new Request('https://edge.example/teacher-roster-create', {
  method: 'POST', headers: { Authorization: 'Bearer test-teacher-token', Origin: 'https://tasmee3-platform.vercel.app' }, body: JSON.stringify(body),
});
const listRequest = () => request({ classId, action: 'list_login_cards' });

beforeEach(async () => {
  vi.resetAllMocks(); vi.resetModules();
  profile = { data: { status: 'active' }, error: null };
  ownerId = teacherId; studentClassMatches = true; cards = [];
  env.STUDENT_AUTH_PEPPER = pepper;
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('Deno', { env: { get: (key: string) => env[key] }, serve: (handler: typeof handle) => { handle = handler; } });
  admin.auth.getUser.mockResolvedValue({ data: { user: { id: teacherId, app_metadata: { role: 'teacher' } } }, error: null });
  admin.from.mockImplementation((table: string) => {
    const chain = { select: vi.fn(), eq: vi.fn(), single: vi.fn() };
    chain.select.mockReturnValue(chain); chain.eq.mockReturnValue(chain);
    chain.single.mockImplementation(async () => {
      if (table === 'profiles') return profile;
      if (table === 'classes') return { data: { id: classId, owner_id: ownerId, name: 'Class', code: 'ABC234' }, error: null };
      if (table === 'students') return { data: studentClassMatches ? { id: studentId, display_name: 'نور', avatar: 'cat', auth_user_id: 'existing-auth' } : null, error: null };
      throw new Error('Unexpected direct table access');
    });
    return chain;
  });
  admin.auth.admin.createUser.mockResolvedValue({ data: { user: { id: 'new-auth-user' } }, error: null });
  verifyAdmin.mockResolvedValue({ user: { id: teacherId }, supabase: admin });
  admin.rpc.mockImplementation(async (name: string, args: Record<string, unknown>) => ({
    data: name === 'create_student_with_login_card' ? args.p_student_id : name === 'list_student_login_cards' ? cards : true, error: null,
  }));
  await import('./index');
});
afterEach(() => vi.unstubAllGlobals());

it('requires a bearer session before any profile or card access', async () => {
  const response = await handle(new Request('https://edge.example/teacher-roster-create', {
    method: 'POST', headers: { Origin: 'https://tasmee3-platform.vercel.app' }, body: JSON.stringify({ classId, action: 'list_login_cards' }),
  }));
  expect(response.status).toBe(401);
  expect((await response.json()).code).toBe('session_required');
  expect(admin.auth.getUser).not.toHaveBeenCalled();
  expect(admin.from).not.toHaveBeenCalled();
  expect(admin.rpc).not.toHaveBeenCalled();
});
it.each(['invalid', 'expired'])('rejects an %s token before listing login cards', async reason => {
  admin.auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: `${reason} token private detail` } });
  const response = await handle(listRequest());
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: 'جلسة الدخول انتهت. سجّل الدخول تاني', code: 'session_required' });
  expect(admin.from).not.toHaveBeenCalled();
  expect(admin.rpc).not.toHaveBeenCalled();
  expect(logAudit).not.toHaveBeenCalled();
});

it.each(['create', 'list'])('rejects a student token before %s roster access', async action => {
  admin.auth.getUser.mockResolvedValue({ data: { user: { id: 'student', app_metadata: { role: 'student' }, user_metadata: { role: 'teacher' } } }, error: null });
  const response = await handle(action === 'list' ? listRequest() : request());
  expect(response.status).toBe(403);
  expect(admin.from).not.toHaveBeenCalled();
  expect(admin.rpc).not.toHaveBeenCalled();
});
it.each([['pending', 'staff_approval_required'], ['suspended', 'staff_inactive']])('keeps %s staff blocked from login cards', async (status, code) => {
  profile = { data: { status }, error: null };
  const response = await handle(listRequest());
  expect(response.status).toBe(403);
  expect((await response.json()).code).toBe(code);
  expect(admin.rpc).not.toHaveBeenCalled();
});
it('distinguishes backend profile failure without exposing database details', async () => {
  profile = { data: null, error: { message: 'private database detail' } };
  const response = await handle(listRequest());
  expect(response.status).toBe(503);
  expect((await response.json()).code).toBe('profile_unavailable');
  expect(admin.rpc).not.toHaveBeenCalled();
});
it('rejects another teacher’s class before reading or auditing codes', async () => {
  ownerId = 'different-teacher';
  const response = await handle(listRequest());
  expect(response.status).toBe(403);
  expect((await response.json()).code).toBe('class_access_denied');
  expect(admin.rpc).not.toHaveBeenCalled();
  expect(logAudit).not.toHaveBeenCalled();
});
it('creates a bcrypt verifier and encrypted card through one atomic service RPC', async () => {
  const response = await handle(request());
  expect(response.status).toBe(200);
  const result = await response.json();
  const call = admin.rpc.mock.calls.find(([name]) => name === 'create_student_with_login_card')!;
  expect(result.students).toHaveLength(1);
  expect(result.students[0].loginPin).toMatch(/^\d{4}$/);
  expect(call[1]).toMatchObject({ p_class_id: classId, p_display_name: 'نور', p_pin: result.students[0].loginPin });
  expect(await decryptStudentPin(call[1].p_student_id as string, call[1].p_pin_ciphertext, pepper)).toBe(result.students[0].loginPin);
  expect(admin.from).not.toHaveBeenCalledWith('students');
  expect(admin.auth.admin.createUser).toHaveBeenCalledWith(expect.objectContaining({ app_metadata: { role: 'student' }, password: expect.stringMatching(/^[a-f0-9]{64}$/) }));
  expect(logAudit).toHaveBeenCalledWith(admin, teacherId, 'teacher', 'teacher_roster_create', 'class', classId, { count: 1 });
  expect(response.headers.get('cache-control')).toBe('no-store');
});
it.each(['create', 'list'])('rejects missing pepper before %s operations', async action => {
  delete env.STUDENT_AUTH_PEPPER;
  const response = await handle(action === 'list' ? listRequest() : request());
  expect(response.status).toBe(503);
  expect((await response.json()).code).toBe('student_auth_not_configured');
  expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  expect(admin.rpc).not.toHaveBeenCalled();
});
it('cleans up a newly provisioned Auth user when the atomic database write fails', async () => {
  admin.rpc.mockResolvedValue({ data: null, error: { message: 'private transaction detail' } });
  const response = await handle(request());
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain('private');
  expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith('new-auth-user');
  expect(admin.from).not.toHaveBeenCalledWith('students');
});
it('requires verified administrator MFA before the class ownership override', async () => {
  admin.auth.getUser.mockResolvedValue({ data: { user: { id: teacherId, app_metadata: { role: 'super_admin' } } }, error: null });
  ownerId = 'different-teacher';
  verifyAdmin.mockRejectedValue(new Response(JSON.stringify({ error: 'MFA required', code: 'mfa_required' }), { status: 403 }));
  const response = await handle(listRequest());
  expect(response.status).toBe(403);
  expect((await response.json()).code).toBe('mfa_required');
  expect(admin.from).not.toHaveBeenCalled();
  expect(admin.rpc).not.toHaveBeenCalled();
});
it('allows an MFA-verified administrator to list another teacher’s cards', async () => {
  admin.auth.getUser.mockResolvedValue({ data: { user: { id: teacherId, app_metadata: { role: 'super_admin' } } }, error: null });
  ownerId = 'different-teacher';
  expect((await handle(listRequest())).status).toBe(200);
  expect(verifyAdmin).toHaveBeenCalledTimes(1);
});
it('returns the saved original PIN and null for unsaved or unrecoverable legacy cards without changing credentials', async () => {
  cards = [
    { id: studentId, name: 'نور', avatar: 'cat', pin_ciphertext: await encryptStudentPin(studentId, '0012', pepper) },
    { id: '44444444-4444-4444-8444-444444444444', name: 'Old', avatar: 'bear', pin_ciphertext: null },
    { id: '55555555-5555-4555-8555-555555555555', name: 'Unavailable', avatar: 'owl', pin_ciphertext: await encryptStudentPin(studentId, '9876', pepper) },
  ];
  const response = await handle(listRequest());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ success: true, classCode: 'ABC234', className: 'Class', students: [
    { id: studentId, name: 'نور', avatar: 'cat', loginPin: '0012' },
    { id: cards[1].id, name: 'Old', avatar: 'bear', loginPin: null },
    { id: cards[2].id, name: 'Unavailable', avatar: 'owl', loginPin: null },
  ] });
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(admin.rpc).toHaveBeenCalledExactlyOnceWith('list_student_login_cards', { p_class_id: classId });
  expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  expect(logAudit).toHaveBeenCalledExactlyOnceWith(admin, teacherId, 'teacher', 'student_login_cards_view', 'class', classId, {});
});
it('returns an empty class without inventing students or PINs', async () => {
  const response = await handle(listRequest());
  expect(await response.json()).toEqual({ success: true, students: [], classCode: 'ABC234', className: 'Class' });
});
it('returns the entire aggregated class including students beyond 1000 entries', async () => {
  cards = Array.from({ length: 1200 }, (_, index) => ({
    id: `44444444-4444-4444-8444-${String(index).padStart(12, '0')}`, name: `Student ${index}`, avatar: 'cat', pin_ciphertext: null,
  }));
  const response = await handle(listRequest());
  const result = await response.json();
  expect(response.status).toBe(200);
  expect(result.students).toHaveLength(1200);
  expect(result.students.at(-1)).toMatchObject({ id: cards[1199].id, name: 'Student 1199', loginPin: null });
  expect(admin.rpc).toHaveBeenCalledExactlyOnceWith('list_student_login_cards', { p_class_id: classId });
});
it('requires audit availability before reading and returning credentials', async () => {
  logAudit.mockRejectedValue(new Error('private audit failure'));
  expect((await handle(listRequest())).status).toBe(500);
  expect(admin.rpc).not.toHaveBeenCalled();
});
it('uses a stable safe response when the private card RPC is unavailable', async () => {
  admin.rpc.mockResolvedValue({ data: null, error: { message: 'private schema detail' } });
  const response = await handle(listRequest());
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: 'تعذّر تحميل بطاقات الدخول. جرّب مرة أخرى.', code: 'login_cards_unavailable' });
});
it('resets the requested student atomically without recreating their identity', async () => {
  const response = await handle(request({ classId, action: 'reset_pin', studentId }));
  expect(response.status).toBe(200);
  const result = await response.json();
  const call = admin.rpc.mock.calls.find(([name]) => name === 'reset_student_login_card')!;
  expect(call[1]).toMatchObject({ p_student_id: studentId, p_class_id: classId, p_pin: result.students[0].loginPin });
  expect(await decryptStudentPin(studentId, call[1].p_pin_ciphertext, pepper)).toBe(result.students[0].loginPin);
  expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  expect(logAudit).toHaveBeenCalledWith(admin, teacherId, 'teacher', 'student_pin_reset', 'student', studentId, {});
});
it('refuses to reset a student outside the authorized class', async () => {
  studentClassMatches = false;
  expect((await handle(request({ classId, action: 'reset_pin', studentId }))).status).toBe(404);
  expect(admin.rpc).not.toHaveBeenCalled();
});
it('hides transaction errors without falling back to a non-atomic credential update', async () => {
  admin.rpc.mockResolvedValue({ data: null, error: { message: 'private database failure' } });
  const response = await handle(request({ classId, action: 'reset_pin', studentId }));
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain('private');
  expect(admin.rpc).toHaveBeenCalledTimes(1);
});
it('rejects unknown actions and extra credential fields', async () => {
  expect((await handle(request({ classId, action: 'recover_all_pins' }))).status).toBe(400);
  expect((await handle(request({ classId, action: 'list_login_cards', studentId }))).status).toBe(400);
  expect(admin.rpc).not.toHaveBeenCalled();
});

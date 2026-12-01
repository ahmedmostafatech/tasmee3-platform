import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { decryptStudentPin } from '../_shared/student-pin-vault';

const { admin, signIn } = vi.hoisted(() => ({
  admin: { rpc: vi.fn(), from: vi.fn(), auth: { admin: { updateUserById: vi.fn() } } },
  signIn: vi.fn(),
}));
vi.mock('../_shared/auth.ts', () => ({ getAdminClient: () => admin }));
vi.mock('https://esm.sh/@supabase/supabase-js@2.49.1', () => ({
  createClient: () => ({ auth: { signInWithPassword: signIn } }),
}));

let handle: (request: Request) => Promise<Response>;
const studentId = '11111111-1111-4111-8111-111111111111';
const authId = '22222222-2222-4222-8222-222222222222';
const origin = 'https://school.example';
const environment: Record<string, string> = {
  APP_ORIGIN: origin, STUDENT_AUTH_PEPPER: 'test-only-pepper-that-is-over-thirty-two-characters',
  SUPABASE_URL: 'https://db.example', SUPABASE_ANON_KEY: 'test-public-key',
};
const login = (body: unknown = { classCode: 'ABC234', studentId, secret: '🍎⭐🚗' }) => new Request('https://edge.example/student-auth', {
  method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-real-ip': '192.0.2.1' }, body: JSON.stringify(body),
});

beforeEach(async () => {
  vi.resetAllMocks();
  environment.APP_ORIGIN = origin;
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('Deno', { env: { get: (key: string) => environment[key] }, serve: (handler: typeof handle) => { handle = handler; } });
  admin.rpc.mockImplementation(async (name: string) => ({ data: name === 'consume_student_auth_rate' ? true : authId, error: null }));
  admin.auth.admin.updateUserById.mockResolvedValue({ error: null });
  admin.from.mockReturnValue({ insert: vi.fn().mockResolvedValue({ error: null }) });
  signIn.mockResolvedValue({ data: { user: { app_metadata: { role: 'student' } }, session: { access_token: 'test-access', refresh_token: 'test-refresh' } }, error: null });
  vi.resetModules();
  await import('./index');
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('student-auth HTTP boundary', () => {
  it('hides the picker when the global join flag is disabled', async () => {
    const chain = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() };
    chain.select.mockReturnValue(chain); chain.eq.mockReturnValue(chain);
    chain.maybeSingle.mockResolvedValue({ data: { enabled: false }, error: null });
    admin.from.mockReturnValue(chain);
    const response = await handle(new Request('https://edge.example?classCode=ABC234', { headers: { origin } }));
    expect(await response.json()).toEqual({ students: [] });
    expect(admin.from).toHaveBeenCalledTimes(1);
  });
  it('returns student tokens only after a verified secret', async () => {
    const response = await handle(login());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ access_token: 'test-access', refresh_token: 'test-refresh' });
    expect(admin.rpc).toHaveBeenCalledWith('verify_student_secret', { p_class_code: 'ABC234', p_student_id: studentId, p_secret: '🍎⭐🚗' });
    expect(signIn).toHaveBeenCalledWith({ email: `s-${studentId}@students.invalid`, password: expect.stringMatching(/^[a-f0-9]{64}$/) });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
  it('accepts a four-digit PIN including a leading zero', async () => {
    expect((await handle(login({classCode:'ABC234',studentId,secret:'0123'}))).status).toBe(200);
    expect(admin.rpc).toHaveBeenCalledWith('verify_student_secret',{p_class_code:'ABC234',p_student_id:studentId,p_secret:'0123'});
    const backfill = admin.rpc.mock.calls.find(([name]) => name === 'backfill_student_login_card')!;
    expect(backfill[1]).toMatchObject({ p_student_id: studentId, p_auth_user_id: authId, p_pin: '0123' });
    expect(await decryptStudentPin(studentId, backfill[1].p_pin_ciphertext, environment.STUDENT_AUTH_PEPPER)).toBe('0123');
  });
  it('does not try to recover a numeric PIN from a legacy picture password', async () => {
    expect((await handle(login())).status).toBe(200);
    expect(admin.rpc.mock.calls.some(([name]) => name === 'backfill_student_login_card')).toBe(false);
  });
  it.each(['returned', 'thrown'])('keeps a successful numeric login working when backfill fails with a %s error', async failure => {
    admin.rpc.mockImplementation(async (name: string) => {
      if (name === 'backfill_student_login_card') {
        if (failure === 'thrown') throw new Error('private recovery failure');
        return { data: null, error: { message: 'private recovery failure' } };
      }
      return { data: name === 'consume_student_auth_rate' ? true : authId, error: null };
    });
    const response = await handle(login({ classCode: 'ABC234', studentId, secret: '0123' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ access_token: 'test-access', refresh_token: 'test-refresh' });
  });
  it('uses the same generic response for an incorrect, locked or unavailable student', async () => {
    admin.rpc.mockImplementation(async (name: string) => ({ data: name === 'consume_student_auth_rate' ? true : null, error: null }));
    const response = await handle(login());
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'استنى شوية وجرّب تاني' });
    expect(signIn).not.toHaveBeenCalled();
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
  it('stops rate-limited requests before credential verification', async () => {
    admin.rpc.mockResolvedValue({ data: false, error: null });
    expect((await handle(login())).status).toBe(429);
    expect(admin.rpc).toHaveBeenCalledTimes(1);
  });
  it('fails closed when rate-limit storage fails', async () => {
    admin.rpc.mockResolvedValue({ data: null, error: { message: 'private database detail' } });
    const response = await handle(login());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('private');
  });
  it('rejects a caller-provided role and malformed secrets', async () => {
    expect((await handle(login({ classCode: 'ABC234', studentId, secret: '🍎⭐🚗', role: 'teacher' }))).status).toBe(400);
    expect((await handle(login({ classCode: 'ABC234', studentId, secret: 'abc' }))).status).toBe(400);
    expect(signIn).not.toHaveBeenCalled();
  });
  it('does not return teacher tokens if the auth mapping is inconsistent', async () => {
    signIn.mockResolvedValue({ data: { user: { app_metadata: { role: 'teacher' } }, session: { access_token: 'test-access' } }, error: null });
    expect((await handle(login())).status).toBe(401);
    expect(admin.rpc.mock.calls.some(([name]) => name === 'backfill_student_login_card')).toBe(false);
  });
  it('rejects other origins and does not allow wildcard CORS', async () => {
    const response = await handle(new Request('https://edge.example', { headers: { origin: 'https://attacker.example' } }));
    expect(response.status).toBe(403);
    expect(response.headers.get('access-control-allow-origin')).toBe(origin);
    expect(admin.rpc).not.toHaveBeenCalled();
  });
  it('serves public preflight without exposing data', async () => {
    const response = await handle(new Request('https://edge.example', { method: 'OPTIONS', headers: { origin } }));
    expect(response.status).toBe(204);
    expect(admin.rpc).not.toHaveBeenCalled();
  });
  it('serves the deployed production origin when APP_ORIGIN is absent', async () => {
    delete environment.APP_ORIGIN;
    const response = await handle(new Request('https://edge.example', {
      method: 'OPTIONS', headers: { origin: 'https://tasmee3-platform.vercel.app' },
    }));
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('https://tasmee3-platform.vercel.app');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(admin.rpc).not.toHaveBeenCalled();
  });
  it('never turns missing configuration into a wildcard or an allowed null origin', async () => {
    delete environment.APP_ORIGIN;
    const response = await handle(new Request('https://edge.example', { method: 'OPTIONS', headers: { origin: 'null' } }));
    expect(response.status).toBe(403);
    expect(response.headers.get('access-control-allow-origin')).toBe('https://tasmee3-platform.vercel.app');
  });
  it('accepts an explicitly configured origin with a trailing slash', async () => {
    environment.APP_ORIGIN = `${origin}/`;
    const response = await handle(new Request('https://edge.example', { method: 'OPTIONS', headers: { origin } }));
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe(origin);
  });
  it('exposes only the first name and avatar in the picker', async () => {
    const chain = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(), order: vi.fn(), limit: vi.fn() };
    chain.select.mockReturnValue(chain); chain.eq.mockReturnValue(chain); chain.order.mockReturnValue(chain);
    chain.maybeSingle.mockResolvedValue({ data: { id: 'class-id' }, error: null });
    chain.limit.mockResolvedValue({ data: [{ id: studentId, display_name: 'First Private', avatar: 'cat' }], error: null });
    admin.from.mockReturnValue(chain);
    const response = await handle(new Request('https://edge.example?classCode=ABC234', { headers: { origin } }));
    expect(await response.json()).toEqual({ students: [{ id: studentId, name: 'First', avatar: 'cat' }] });
    expect(chain.eq).toHaveBeenCalledWith('roster_visible', true);
    expect(chain.eq).toHaveBeenCalledWith('join_open', true);
  });
});

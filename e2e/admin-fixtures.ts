import { expect, type Page } from '@playwright/test';

export const adminId = 'a1111111-1111-4111-8111-111111111111';
export const teacherId = 'a2222222-2222-4222-8222-222222222222';
export const classId = 'a3333333-3333-4333-8333-333333333333';
export const studentId = 'a4444444-4444-4444-8444-444444444444';
const factorId = 'a5555555-5555-4555-8555-555555555555';
const date = '2026-12-01T09:00:00Z';
type Role = 'student' | 'teacher' | 'super_admin';

export const adminPages = [
  { path: '/admin', section: 'overview', heading: 'نظرة عامة', file: 'overview' },
  { path: '/admin/teachers', section: 'teachers', heading: 'المعلّمون', file: 'teachers' },
  { path: '/admin/classes', section: 'classes', heading: 'الفصول', file: 'classes' },
  { path: '/admin/students', section: 'students', heading: 'الطلاب', file: 'students' },
  { path: '/admin/content', section: 'content', heading: 'المحتوى والقوالب', file: 'content' },
  { path: '/admin/audit', section: 'audit', heading: 'سجل التدقيق', file: 'audit' },
  { path: '/admin/settings', section: 'settings', heading: 'إعدادات المنصة', file: 'settings' },
  { path: '/admin/health', section: 'health', heading: 'صحة المنصة', file: 'health' },
];

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

export async function adminFixture(page: Page, role: Role = 'super_admin', initialLevel: 'aal1' | 'aal2' = 'aal2') {
  let level = initialLevel;
  const userId = role === 'super_admin' ? adminId : role === 'teacher' ? teacherId : studentId;
  const user = {
    id: userId, aud: 'authenticated', role: 'authenticated', app_metadata: { role },
    user_metadata: { display_name: 'حساب اختبار' }, email: 'fixture@example.invalid', created_at: date,
    factors: [{ id: factorId, factor_type: 'totp', status: 'verified', friendly_name: 'Test factor', created_at: date, updated_at: date }],
  };
  const token = () => `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    sub: userId, role: 'authenticated', app_metadata: { role }, aal: level,
    exp: Math.floor(Date.now() / 1000) + 3600,
    amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }, ...(level === 'aal2' ? [{ method: 'totp', timestamp: Math.floor(Date.now() / 1000) }] : [])],
  })}.test-signature`;
  const session = () => ({ access_token: token(), refresh_token: 'test-only-refresh', expires_in: 3600, token_type: 'bearer', user });
  const reads: Record<string, unknown>[] = [];
  const mutations: { endpoint: string; body: Record<string, unknown> }[] = [];
  const teacher = { id: teacherId, display_name: 'معلّم تجريبي', email: 'teacher@example.invalid', status: 'pending',
    class_count: 1, last_activity: date, created_at: date };
  const classroom = { id: classId, owner_id: teacherId, owner_name: teacher.display_name, name: 'فصل القراءة', code: 'ABC234', archived: false,
    student_count: 2, assignment_count: 1, attempts_7d: 32, created_at: date };
  const student = { id: studentId, auth_user_id: studentId, class_id: classId, class_name: classroom.name, display_name: 'نور', avatar: 'cat', archived: false,
    failed_attempts: 0, locked_until: null, attempt_count: 12, last_activity: date, created_at: date };
  const audit = [{ id: 1, actor_id: adminId, actor_role: 'super_admin', action: 'approve_teacher', target_type: 'user', target_id: teacherId, meta: {}, at: date }];
  let flags = [
    { key: 'join_open', enabled: true, meta: {} }, { key: 'mic_mode', enabled: true, meta: {} },
    { key: 'maintenance_banner', enabled: false, meta: { text: '' } },
    { key: 'retention_days', enabled: true, meta: { value: 365 } },
    { key: 'support_contact', enabled: true, meta: { text: 'تواصل مع إدارة المدرسة' } },
    { key: 'uptime_monitor', enabled: false, meta: { url: '' } },
  ];
  const templateWords = [{ text: 'family', lang: 'en', hint: 'العائلة', emoji: '🏠', pos: 0 }, { text: 'mother', lang: 'en', hint: 'أم', emoji: '👩', pos: 1 }];
  const sections: Record<string, unknown> = {
    overview: {
      kpis: { teachers: 3, classes: 4, students: 12, attempts_today: 17, attempts_7d: 81, dau: 5, wau: 9, lockouts: 1, failed_logins_7d: 2 },
      activity: [{ day: '2026-11-29', attempts: 23 }, { day: '2026-11-30', attempts: 41 }, { day: '2026-12-01', attempts: 17 }],
      top_classes: [{ id: classId, name: classroom.name, attempts: 32 }],
    },
    teachers: { items: [teacher], total: 1 }, classes: { items: [classroom], total: 1 }, students: { items: [student], total: 1 },
    content: { items: [{ id: 'a6666666-6666-4666-8666-666666666666', title: 'Family words', description: 'كلمات العائلة', template_published: true,
      words: templateWords, word_count: templateWords.length, created_at: date }], total: 1 },
    words: { items: [{ id: 'a7777777-7777-4777-8777-777777777777', text: 'family', lang: 'en', hint: 'العائلة', emoji: '🏠', lesson_id: 'a6666666-6666-4666-8666-666666666666',
      lesson_title: 'Family words', owner_name: 'إدارة المنصة' }], total: 1 },
    health: { database_bytes: 10485760, counts: { profiles: 16, classes: 4, students: 12, lessons: 8, words: 34, attempts: 81, audit_log: 3 },
      recent_errors: [], logs_available: false },
  };

  await page.route('https://student-test.supabase.co/**', async route => {
    const url = new URL(route.request().url());
    const body = route.request().postDataJSON() as Record<string, unknown> | null;
    let data: unknown = [];
    let status = 200;
    if (url.pathname === '/auth/v1/user') data = user;
    else if (url.pathname === '/auth/v1/token') data = session();
    else if (url.pathname.endsWith(`/factors/${factorId}/challenge`)) data = { id: 'test-challenge', expires_at: Math.floor(Date.now() / 1000) + 300 };
    else if (url.pathname.endsWith(`/factors/${factorId}/verify`)) { level = 'aal2'; data = session(); }
    else if (url.pathname.endsWith('/profiles')) data = { id: userId, role, display_name: 'حساب اختبار', status: 'active', created_at: date };
    else if (url.pathname.endsWith('/admin_read')) {
      reads.push(body ?? {});
      if (role !== 'super_admin' || level !== 'aal2') {
        status = 403; data = { code: '42501', message: 'Forbidden' };
      } else if (body?.p_section === 'settings') data = { items: flags };
      else if (body?.p_section === 'audit') data = { items: audit, total: audit.length };
      else data = sections[String(body?.p_section)] ?? { items: [], total: 0 };
    } else if (url.pathname.endsWith('/admin_mutate') || url.pathname.startsWith('/functions/v1/admin-')) {
      mutations.push({ endpoint: url.pathname.split('/').at(-1)!, body: body ?? {} });
      if (body?.action === 'approve') teacher.status = 'active';
      if (body?.p_action === 'save_settings') {
        const payload = body.p_payload as { flags?: typeof flags };
        if (payload.flags) flags = payload.flags;
      }
      audit.unshift({ id: audit.length + 1, actor_id: adminId, actor_role: 'super_admin', action: String(body?.action ?? body?.p_action),
        target_type: 'user', target_id: String(body?.targetUserId ?? body?.p_target_id ?? ''), meta: {}, at: date });
      data = { success: true };
    } else if (url.pathname.endsWith('/students')) data = student;
    else if (url.pathname.endsWith('/student_settings')) data = [{ strict_arabic: false }];
    await route.fulfill({ status, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' },
      body: JSON.stringify(data) });
  });
  return { reads, mutations };
}

export async function loginAdminFixture(page: Page) {
  await page.goto('/login');
  await page.getByPlaceholder('teacher@school.com').fill('fixture@example.invalid');
  await page.getByPlaceholder('••••••••••').fill('test-only-password');
  await page.getByRole('button', { name: 'تسجيل الدخول', exact: true }).click();
}

export async function openVerifiedAdmin(page: Page, path = '/admin') {
  const fixture = await adminFixture(page);
  await loginAdminFixture(page);
  await expect(page.getByRole('heading', { name: 'نظرة عامة', exact: true })).toBeVisible();
  if (path !== '/admin') await page.goto(path);
  return fixture;
}

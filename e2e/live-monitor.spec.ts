import { expect, test, type Page } from '@playwright/test';

const teacherId = 'a2222222-2222-4222-8222-222222222222';
const classId = 'b2222222-2222-4222-8222-222222222222';
const assignmentId = 'c2222222-2222-4222-8222-222222222222';
const students = [
  { id: 'student-noor', display_name: 'نور', avatar: 'cat' },
  { id: 'student-mariam', display_name: 'مريم', avatar: 'fox' },
  { id: 'student-adam', display_name: 'آدم', avatar: 'owl' },
];

async function classroomFixture(page: Page) {
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  const user = {
    id: teacherId, aud: 'authenticated', role: 'authenticated', email: 'live-teacher@example.invalid',
    app_metadata: { role: 'teacher' }, user_metadata: {}, created_at: new Date(now).toISOString(),
  };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const expires = Math.floor(now / 1000) + 3600;
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: teacherId, app_metadata: { role: 'teacher' }, role: 'authenticated', exp: expires })}.test-signature`;
  await page.addInitScript(session => localStorage.setItem('tasmee3-auth', JSON.stringify(session)), {
    access_token: token, refresh_token: 'test-refresh-token', expires_in: 3600, expires_at: expires, token_type: 'bearer', user,
  });
  const state = { step: 0, fail: false, requests: [] as Record<string, unknown>[] };
  await page.route('https://student-test.supabase.co/**', async route => {
    const url = new URL(route.request().url());
    let body: unknown = []; let status = 200;
    if (url.pathname === '/auth/v1/user') body = user;
    else if (url.pathname.endsWith('/profiles')) body = { id: teacherId, role: 'teacher', display_name: 'معلّمة الفصل', status: 'active', created_at: user.created_at };
    else if (url.pathname.endsWith('/classes')) body = {
      id: classId, owner_id: teacherId, name: 'فصل المتابعة', code: 'ABC234', join_open: true,
      roster_visible: true, strict_arabic: false, archived: false, created_at: user.created_at,
    };
    else if (url.pathname.endsWith('/students')) body = students.map(student => ({
      ...student, class_id: classId, auth_user_id: null, failed_attempts: 0, locked_until: null,
      archived: false, created_at: user.created_at,
    }));
    else if (url.pathname.endsWith('/classroom_live_snapshot')) {
      state.requests.push(route.request().postDataJSON());
      if (state.fail) { status = 503; body = { code: '503', message: 'Snapshot temporarily unavailable' }; }
      else body = {
        students, assignments: [{ id: assignmentId, title: 'الكلمات الأولى', total_words: 3 }],
        progress: [{
          student_id: students[0].id, assignment_id: assignmentId, session_id: 'session-noor',
          word_id: state.step ? 'word-book' : 'word-cat', word_text: state.step ? 'book' : 'cat',
          word_index: state.step ? 2 : 1, total_words: 3, completed_words: state.step === 2 ? 3 : state.step ? 2 : 1,
          status: state.step === 2 ? 'completed' : 'answering', hints_used: 2, mistakes: 1,
          help_counts: { letter_hint: 2, listen: 3, slow_listen: 1, microphone: 0 }, updated_at: new Date(now).toISOString(),
        }, {
          student_id: students[2].id, assignment_id: assignmentId, session_id: 'session-adam',
          word_id: 'word-book', word_text: 'book', word_index: 2, total_words: 3, completed_words: 3,
          status: 'completed', hints_used: 0, mistakes: 0,
          help_counts: { letter_hint: 0, listen: 1, slow_listen: 0, microphone: 0 }, updated_at: new Date(now).toISOString(),
        }],
      };
    }
    await route.fulfill({ status, contentType: 'application/json', headers: {
      'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS',
    }, body: JSON.stringify(body) });
  });
  return state;
}

async function openMonitor(page: Page) {
  await page.goto(`/teacher/classes/${classId}`);
  await page.getByRole('tab', { name: 'متابعة مباشرة', exact: true }).click();
  const monitor = page.getByRole('region', { name: 'المتابعة المباشرة للفصل' });
  await expect(monitor.getByRole('heading', { name: 'نور', exact: true })).toBeVisible();
  return monitor;
}

test('class live tab shows every student, current word and aid counts, then updates to completed', async ({ page }) => {
  const state = await classroomFixture(page);
  const monitor = await openMonitor(page);
  for (const student of students) await expect(monitor.getByRole('heading', { name: student.display_name, exact: true })).toBeVisible();
  const noor = monitor.getByRole('heading', { name: 'نور', exact: true }).locator('..').locator('..');
  await expect(noor.getByText('cat', { exact: true })).toBeVisible();
  await expect(noor.getByText('يحل الآن', { exact: true })).toBeVisible();
  await expect(noor.getByLabel('تقدم نور')).toHaveAttribute('value', '1');
  await expect(noor.locator('dl > div').filter({ hasText: 'تلميح حرف' }).locator('dd')).toHaveText('2');
  await expect(noor.locator('dl > div').filter({ hasText: 'سماع' }).locator('dd')).toHaveText('3');
  await expect(monitor.getByText('لم يبدأ بعد', { exact: true })).toBeVisible();
  await expect(monitor.getByText('أكمل التدريب', { exact: true })).toHaveCount(1);
  expect(state.requests[0]).toEqual({ p_class_id: classId });

  state.step = 1;
  await page.clock.fastForward(3100);
  await expect(noor.getByText('book', { exact: true })).toBeVisible();
  await expect(noor.getByLabel('تقدم نور')).toHaveAttribute('value', '2');
  state.step = 2;
  await page.clock.fastForward(3100);
  await expect(noor.getByText('أكمل التدريب', { exact: true })).toBeVisible();
  await expect(noor.getByLabel('تقدم نور')).toHaveAttribute('value', '3');
});

test('lost connection retains the last known word and marks stale progress honestly', async ({ page }) => {
  const state = await classroomFixture(page);
  const monitor = await openMonitor(page);
  state.fail = true;
  await page.clock.fastForward(50_000);
  await expect(monitor.getByRole('alert')).toContainText('تعذّر تحميل المتابعة المباشرة');
  await expect(monitor.getByRole('status')).toContainText('البيانات المعروضة قديمة');
  await expect(monitor.getByText('التحديث متوقف', { exact: true })).toBeVisible();
  await expect(monitor.getByText('cat', { exact: true })).toBeVisible();
  await expect(monitor.getByText('أكمل التدريب', { exact: true })).toBeVisible();
});

test('live classroom is readable on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 851 });
  await classroomFixture(page);
  const monitor = await openMonitor(page);
  await expect(monitor.getByRole('combobox')).toBeVisible();
  await expect(monitor.getByRole('heading', { name: 'مريم', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'docs/reports/img/teacher-live-monitor-mobile.png', fullPage: true });
});

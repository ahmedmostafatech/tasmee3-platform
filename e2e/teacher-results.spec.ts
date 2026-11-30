import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const teacherId = 'a1111111-1111-4111-8111-111111111111';
const classId = 'b1111111-1111-4111-8111-111111111111';
const day = new Date().toISOString().slice(0, 10);
const students = [
  { id: 's-one', display_name: 'نور', avatar: 'cat', archived: false },
  { id: 's-two', display_name: '=SUM(A1)', avatar: 'owl', archived: false },
  { id: 's-three', display_name: 'مريم', avatar: 'fox', archived: false },
];
const words = [
  { id: 'w-one', text: 'cat', lang: 'en', lesson_id: 'lesson' },
  { id: 'w-two', text: 'book', lang: 'en', lesson_id: 'lesson' },
];
const base = { id: 1, student_id: 's-one', word_id: 'w-one', assignment_id: 'assignment', mode: 'exam', typed: 'cat', correct: true, mistakes: 0, hints: 0, ms: 1000, created_at: `${day}T08:00:00Z` };
const attempts = [base,
  { ...base, id: 2, typed: 'bat', correct: false, mistakes: 1, ms: 3000 },
  { ...base, id: 3, student_id: 's-two', word_id: 'w-two', typed: 'bok', correct: false, mistakes: 1, ms: 5000 },
  { ...base, id: 4, student_id: 's-two', word_id: 'w-two', typed: 'book', ms: 3000 },
];

async function teacherFixture(page: Page, options: { error?: boolean; empty?: boolean } = {}) {
  const user = { id: teacherId, aud: 'authenticated', role: 'authenticated', email: 'test-teacher@example.invalid',
    app_metadata: { role: 'teacher' }, user_metadata: {}, created_at: `${day}T00:00:00Z` };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: teacherId, app_metadata: { role: 'teacher' }, role: 'authenticated', exp: expires })}.test-signature`;
  await page.addInitScript(session => localStorage.setItem('tasmee3-auth', JSON.stringify(session)), {
    access_token: token, refresh_token: 'test-refresh-token', expires_in: 3600, expires_at: expires, token_type: 'bearer', user,
  });
  const requests: Record<string, unknown>[] = [];
  await page.route('https://student-test.supabase.co/**', async route => {
    const url = new URL(route.request().url());
    let body: unknown = []; let status = 200;
    if (url.pathname.endsWith('/profiles')) body = { id: teacherId, role: 'teacher', display_name: 'معلّم الاختبار', status: 'active', created_at: user.created_at };
    else if (url.pathname.endsWith('/classes')) body = [{ id: classId, name: 'فصل النور' }];
    else if (url.pathname.endsWith('/teacher_results')) {
      requests.push(route.request().postDataJSON());
      if (options.error) { status = 403; body = { message: 'Forbidden' }; }
      else body = { class: { id: classId, name: 'فصل النور', strict_arabic: false }, students, words,
        attempts: options.empty ? [] : attempts, total_attempts: options.empty ? 0 : 4, truncated: false,
        summary: options.empty ? { attempts: 0, participants: 0, correct: 0, total_ms: 0 } : { attempts: 4, participants: 2, correct: 2, total_ms: 12000 } };
    } else if (url.pathname === '/auth/v1/user') body = user;
    await route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' }, body: JSON.stringify(body) });
  });
  return requests;
}

test('teacher results match the seeded raw attempts, drill down and export safely', async ({ page }) => {
  const requests = await teacherFixture(page);
  await page.goto(`/teacher/results/${classId}`);
  await expect(page.getByRole('heading', { name: 'نتائج فصل النور', exact: true })).toBeVisible();
  await expect(page.getByText('2 / 3', { exact: true })).toBeVisible();
  const heatmap = page.getByRole('table').filter({ has: page.getByText('دقة كل طالب في كل كلمة', { exact: true }) });
  await expect(heatmap.getByRole('row').filter({ has: page.getByRole('button', { name: 'نور', exact: true }) })).toContainText('50%');
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'تصدير CSV', exact: true }).click();
  const download = await downloadEvent;
  const path = await download.path();
  expect(path).toBeTruthy();
  const csv = await readFile(path!, 'utf8');
  expect(csv).toContain('"\'=SUM(A1)"');
  expect(csv).toContain('"bat"');
  await page.getByRole('button', { name: 'نور', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'تفاصيل الطالب: نور' })).toBeVisible();
  await expect(dialog.getByText('50%', { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: 'docs/reports/img/phase-4-teacher-student-detail.png', fullPage: true });
  await dialog.getByRole('button', { name: 'إغلاق', exact: true }).click();
  await expect(page.getByRole('img', { name: 'المحاولات اليومية' })).toBeVisible();
  expect(requests[0]).toMatchObject({ p_class_id: classId, p_limit: 1000, p_offset: 0 });
  await page.screenshot({ path: 'docs/reports/img/phase-4-teacher-results.png', fullPage: true });
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'تصدير CSV', exact: true })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'نتائج فصل النور', exact: true })).toBeVisible();
});

test('teacher results show empty and retry states', async ({ page }) => {
  await teacherFixture(page, { empty: true });
  await page.goto(`/teacher/results/${classId}`);
  await expect(page.getByRole('heading', { name: 'لسه مفيش تدريب في الفترة دي' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'تصدير CSV', exact: true })).toBeDisabled();
});

test('teacher results fail closed when the class RPC returns forbidden', async ({ page }) => {
  await teacherFixture(page, { error: true });
  await page.goto(`/teacher/results/${classId}`);
  await expect(page.getByRole('alert').filter({ hasText: 'تعذر تحميل النتائج' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'جرّب تاني', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'نتائج فصل النور', exact: true })).toHaveCount(0);
});

test('teacher results remain readable on a phone without horizontal page overflow', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 851 });
  await teacherFixture(page);
  await page.goto(`/teacher/results/${classId}`);
  await expect(page.getByRole('heading', { name: 'نتائج فصل النور', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'docs/reports/img/phase-4-teacher-results-mobile.png', fullPage: true });
});

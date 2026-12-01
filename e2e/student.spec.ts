import { expect, test, type Page } from '@playwright/test';
import type { PracticeSettings } from '../src/features/practice/settings';

const userId = '11111111-1111-4111-8111-111111111111';
const studentId = '22222222-2222-4222-8222-222222222222';
const assignmentId = '33333333-3333-4333-8333-333333333333';
const wordId = '44444444-4444-4444-8444-444444444444';
const user = { id: userId, aud: 'authenticated', role: 'authenticated', app_metadata: { role: 'student' },
  user_metadata: { display_name: 'نور' }, email: `s-${studentId}@students.invalid`, created_at: '2026-11-30T00:00:00Z' };
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: userId, role: 'authenticated', app_metadata: { role: 'student' }, exp: Math.floor(Date.now() / 1000) + 3600 })}.test-signature`;

async function fixture(page: Page, mode = 'guided', inputStyle = 'keyboard', lang: 'ar' | 'en' = 'en', practiceSettings?: Partial<PracticeSettings>) {
  const delivered: Record<string, unknown>[] = [];
  const progressReports: Record<string, unknown>[] = [];
  const words = [{ id: wordId, text: lang === 'ar' ? 'أسد' : 'cat', lang, emoji: '🦁', hint: '', image_path: null, audio_path: null, pos: 0 }];
  if (mode.startsWith('pick_')) words.push({ ...words[0], id: '55555555-5555-4555-8555-555555555555', text: lang === 'ar' ? 'قطة' : 'dog', emoji: '🐶', pos: 1 });
  const assignments = [{ id: assignmentId, mode, input_style: inputStyle, lesson: { title: 'حيوانات جميلة', words,
    ...(practiceSettings ? { practice_settings: practiceSettings } : {}),
  } }];
  await page.route('https://student-test.supabase.co/**', async route => {
    const url = new URL(route.request().url());
    let body: unknown = [];
    if (url.pathname.endsWith('/student-auth')) {
      body = route.request().method() === 'GET' ? { students: [{ id: studentId, name: 'نور', avatar: 'cat' }] }
        : { access_token: token, refresh_token: 'test-refresh-token' };
    } else if (url.pathname === '/auth/v1/user') body = user;
    else if (url.pathname === '/auth/v1/token') body = { access_token: token, refresh_token: 'test-refresh-token', expires_in: 3600, token_type: 'bearer', user };
    else if (url.pathname.endsWith('/profiles')) body = { id: userId, role: 'student', display_name: 'نور', status: 'active', created_at: user.created_at };
    else if (url.pathname.endsWith('/students')) body = { id: studentId, auth_user_id: userId, class_id: 'class-one', display_name: 'نور', avatar: 'cat' };
    else if (url.pathname.endsWith('/assignments')) body = assignments;
    else if (url.pathname.endsWith('/student_settings')) body = [{ strict_arabic: false }];
    else if (url.pathname.endsWith('/submit_attempt')) {
      delivered.push(route.request().postDataJSON()); body = delivered.length;
    } else if (url.pathname.endsWith('/report_practice_progress')) {
      if (route.request().method() === 'POST') progressReports.push(route.request().postDataJSON());
      body = null;
    }
    await route.fulfill({ status: 200, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' },
      body: JSON.stringify(body) });
  });
  return { delivered, words, progressReports };
}

async function login(page: Page, audioEnabled = true) {
  await page.goto('/student/login?classCode=ABC234');
  await page.getByRole('button', { name: /نور/ }).click();
  await page.getByLabel('اكتب رقم الدخول الموجود على بطاقتك', { exact: true }).fill('1234');
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'أهلًا يا نور!' })).toBeVisible();
  await page.getByRole('link', { name: /حيوانات جميلة/ }).click();
  await expect(page.getByLabel('إجابتك', { exact: true }).or(page.locator('.pick-grid'))).toBeVisible();
  if (audioEnabled) await expect(page.getByRole('button', { name: '🔊 اسمع الكلمة', exact: true })).toBeVisible();
}

test('a fresh student without a class link is guided to their teacher', async ({page}) => {
  await fixture(page);
  await page.goto('/student/login');
  await expect(page.getByText('افتح رابط الفصل اللي المدرّس بعتهولك.')).toBeVisible();
  await expect(page.getByLabel('كود الفصل', {exact:true})).toHaveCount(0);
});

test('the class link survives a fresh visit and Arabic PIN digits are normalized', async ({page}) => {
  await fixture(page);
  await page.goto('/student/login?classCode=ABC234');
  await expect(page.getByRole('button',{name:/نور/})).toBeVisible();
  await page.goto('/student/login');
  await page.getByRole('button',{name:/نور/}).click();
  await page.screenshot({path:'docs/reports/img/auth-simple-student-login.png',fullPage:true});
  const request = page.waitForRequest(request => request.url().endsWith('/student-auth') && request.method() === 'POST');
  await page.getByLabel('اكتب رقم الدخول الموجود على بطاقتك',{exact:true}).fill('٠١٢٣');
  await page.getByRole('button',{name:'دخول',exact:true}).click();
  expect((await request).postDataJSON()).toEqual({classCode:'ABC234',studentId,secret:'0123'});
  await expect(page.getByRole('heading',{name:'أهلًا يا نور!'})).toBeVisible();
});

test('full student journey saves a keyboard attempt and shows stars', async ({ page }) => {
  const { delivered } = await fixture(page);
  await login(page);
  await page.getByLabel('إجابتك', { exact: true }).fill('cat');
  await page.getByRole('button', { name: /الكلمة اللي بعدها/ }).click();
  await expect(page.getByRole('heading', { name: /عاش يا بطل/ })).toBeVisible();
  await expect.poll(() => delivered.length).toBe(1);
  expect(delivered[0]).toMatchObject({ p_word_id: wordId, p_assignment_id: assignmentId, p_typed: 'cat', p_correct: true, p_mistakes: 0 });
  await expect(page.getByLabel('3 نجوم من 3')).toBeVisible();
  await page.screenshot({ path: 'docs/reports/img/phase-3-results-desktop.png', fullPage: true });
});

test('Arabic tiles accept normalized alef and soft-correct a wrong letter', async ({ page }) => {
  const { delivered } = await fixture(page, 'guided', 'tiles', 'ar');
  await login(page);
  await page.getByLabel('إجابتك', { exact: true }).fill('ب');
  await expect(page.getByRole('status').filter({ hasText: 'قربت!' })).toBeVisible();
  for (const letter of ['أ', 'س', 'د']) await page.getByRole('button', { name: `حرف ${letter}`, exact: true }).first().click();
  await page.getByRole('button', { name: /الكلمة اللي بعدها/ }).click();
  await expect.poll(() => delivered.length).toBe(1);
  expect(delivered[0].p_mistakes).toBe(1);
});

test('exam allows two tries and records the incorrect answer before showing the correction', async ({ page }) => {
  const { delivered } = await fixture(page, 'exam');
  await login(page);
  for (const answer of ['dog', 'bat']) {
    await page.getByLabel('إجابتك', { exact: true }).fill(answer);
    await page.getByRole('button', { name: 'خلصت الكلمة' }).click();
  }
  await page.getByRole('button', { name: /الكلمة اللي بعدها/ }).click();
  await expect.poll(() => delivered.length).toBe(1);
  expect(delivered[0]).toMatchObject({ p_correct: false, p_typed: 'bat', p_mistakes: 2 });
});

test('an explicit full alphabet setting overrides an assignment using tiles', async ({ page }) => {
  await fixture(page, 'guided', 'tiles', 'en', { letter_mode: 'all', auto_play_audio: false });
  await login(page);
  await expect(page.getByRole('button', { name: /^حرف / })).toHaveCount(26);
  await expect(page.getByRole('button', { name: 'حرف z', exact: true })).toBeVisible();
});

test('disabled lesson help hides audio, slow playback, hints and microphone controls', async ({ page }) => {
  await fixture(page, 'guided', 'keyboard', 'en', {
    allow_audio: false, allow_slow_audio: false, auto_play_audio: false,
    allow_hints: false, allow_microphone: false, show_word_hint: false,
  });
  await login(page, false);
  await expect(page.getByRole('button', { name: '🔊 اسمع الكلمة', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '🐢 اسمع بالراحة', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '🔊 التعليمات', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '💡 ساعدني', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /جرّب تقولها/ })).toHaveCount(0);
  await page.getByLabel('إجابتك', { exact: true }).fill('cat');
  await expect(page.getByRole('button', { name: /الكلمة اللي بعدها/ })).toBeVisible();
});

for (const letterMode of ['word', 'custom'] as const) test(`${letterMode} letter mode provides only its requested tiles`, async ({ page }) => {
  await fixture(page, 'guided', 'keyboard', 'en', { letter_mode: letterMode, custom_letters: 'xz', auto_play_audio: false });
  await login(page);
  await expect(page.getByRole('button', { name: /^حرف / })).toHaveCount(letterMode === 'word' ? 3 : 5);
  await expect(page.getByRole('button', { name: 'حرف q', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'حرف x', exact: true })).toHaveCount(letterMode === 'word' ? 0 : 1);
  for (const letter of ['c', 'a', 't']) await page.getByRole('button', { name: `حرف ${letter}`, exact: true }).click();
  await expect(page.getByRole('button', { name: /الكلمة اللي بعدها/ })).toBeVisible();
});

test('lesson hint limit and exam attempt count are enforced', async ({ page }) => {
  const { delivered } = await fixture(page, 'exam', 'keyboard', 'en', { hint_limit: 1, exam_attempts: 1, auto_play_audio: false });
  await login(page);
  const hint = page.getByRole('button', { name: '💡 ساعدني', exact: true });
  await hint.click();
  await expect(hint).toBeDisabled();
  await page.getByLabel('إجابتك', { exact: true }).fill('dog');
  await page.getByRole('button', { name: 'خلصت الكلمة', exact: true }).click();
  await expect(page.getByRole('button', { name: /الكلمة اللي بعدها/ })).toBeVisible();
  await expect.poll(() => delivered.length).toBe(1);
  expect(delivered[0]).toMatchObject({ p_correct: false, p_typed: 'dog', p_mistakes: 1, p_hints: 1 });
});

test('live progress reports assistance counts and preserves saved word completion through replay', async ({ page }) => {
  const { progressReports } = await fixture(page, 'guided', 'keyboard', 'en', { auto_play_audio: false });
  await login(page);
  await expect.poll(() => progressReports.length).toBeGreaterThan(0);
  expect(progressReports[0]).toMatchObject({ p_word_id: wordId, p_status: 'answering', p_completed_words: 0 });
  await page.getByRole('button', { name: '🔊 اسمع الكلمة', exact: true }).click();
  await page.getByRole('button', { name: '🐢 اسمع بالراحة', exact: true }).click();
  await page.getByRole('button', { name: '💡 ساعدني', exact: true }).click();
  await page.getByLabel('إجابتك', { exact: true }).fill('cat');
  await expect(page.getByRole('button', { name: /الكلمة اللي بعدها/ })).toBeVisible();
  await page.getByRole('button', { name: '🔊 اسمع الكلمة', exact: true }).click();
  await expect.poll(() => progressReports.at(-1)).toMatchObject({ p_status: 'word_complete', p_completed_words: 1,
    p_hints_used: 1, p_help_counts: { letter_hint: 1, listen: 2, slow_listen: 1, microphone: 0 } });
  await page.getByRole('button', { name: /الكلمة اللي بعدها/ }).click();
  await expect.poll(() => progressReports.at(-1)).toMatchObject({ p_status: 'completed', p_completed_words: 1,
    p_hints_used: 1, p_help_counts: { letter_hint: 1, listen: 2, slow_listen: 1, microphone: 0 } });
});

for (const mode of ['pick_word', 'pick_picture']) test(`${mode} records a correct selection`, async ({ page }) => {
  const { delivered } = await fixture(page, mode);
  await login(page);
  await page.getByRole('button', { name: mode === 'pick_word' ? 'cat' : '🦁', exact: true }).click();
  await page.getByRole('button', { name: /الكلمة اللي بعدها/ }).click();
  await expect.poll(() => delivered.length).toBe(1);
  expect(delivered[0]).toMatchObject({ p_mode: mode, p_correct: true, p_typed: 'cat' });
});

test('real IndexedDB queues offline work and syncs once after reconnect', async ({ page, context }) => {
  const { delivered } = await fixture(page);
  await login(page);
  await context.setOffline(true);
  await page.getByLabel('إجابتك', { exact: true }).fill('cat');
  await page.getByRole('button', { name: /الكلمة اللي بعدها/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'شغلك محفوظ هنا' }).first()).toBeVisible();
  expect(delivered).toHaveLength(0);
  const pendingId = await page.evaluate(async () => new Promise<string>((resolve, reject) => {
    const request = indexedDB.open('tasmee3-student', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const records = database.transaction('attempts').objectStore('attempts').getAll();
      records.onsuccess = () => { database.close(); resolve(records.result[0].id); };
    };
  }));
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => delivered.length).toBe(1);
  expect(delivered[0].p_client_attempt_id).toBe(pendingId);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByRole('status').filter({ hasText: 'اتحفظ شغلك!' }).first()).toBeVisible();
  expect(delivered).toHaveLength(1);
});

test('student cannot enter staff routes', async ({ page }) => {
  await fixture(page);
  await login(page);
  await page.goto('/teacher');
  await expect(page).toHaveURL(/\/student$/);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/student$/);
});

test('idle session signs out after 30 minutes, including a sleeping tab', async ({ page }) => {
  await fixture(page);
  await login(page);
  await page.evaluate(id => sessionStorage.setItem(`tasmee3-activity:${id}`, String(Date.now() - 31 * 60 * 1000)), userId);
  await page.reload();
  await expect(page).toHaveURL(/\/student\/login$/);
});

for (const viewport of [{ width: 393, height: 851 }, { width: 851, height: 393 }, { width: 820, height: 1180 }]) {
  test(`responsive student play ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await fixture(page, 'guided', 'tiles', 'ar');
    await login(page);
    await expect(page.getByLabel('إجابتك', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const buttons = await page.getByRole('button').evaluateAll(elements => elements.filter(element => !(element as HTMLButtonElement).disabled).map(element => element.getBoundingClientRect().height));
    expect(buttons.every(height => height >= 64)).toBe(true);
    await page.screenshot({ path: `docs/reports/img/phase-3-play-${viewport.width}x${viewport.height}.png`, fullPage: true });
  });
}

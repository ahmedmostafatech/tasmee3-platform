import { expect, test, type Page } from '@playwright/test';

const teacherId = 'a2111111-1111-4111-8111-111111111111';
const userId = 'a2222222-2222-4222-8222-222222222222';
const studentId = 'b2111111-1111-4111-8111-111111111111';
const classId = 'c2111111-1111-4111-8111-111111111111';
const assignmentId = 'd2111111-1111-4111-8111-111111111111';
const day = new Date().toISOString().slice(0, 10);
const words = ['cat', 'book', 'dog'].map((text, pos) => ({ id: `word-${pos}`, text, lang: 'en', hint: '', emoji: '',
  image_path: null, audio_path: null, pos, lesson_id: 'lesson', archived: false }));
const assignments = [{ id: assignmentId, mode: 'guided', input_style: 'keyboard', lesson: { title: 'كلمات للمراجعة', words,
  practice_settings: { allow_audio: false, allow_microphone: false } } }];

function state() {
  const base = { student_id: studentId, assignment_id: assignmentId, mode: 'guided', hints: 0, ms: 1000, created_at: `${day}T08:00:00Z` };
  return {
    requests: [] as { assignment_id: string; word_ids: string[]; requested_at: string }[],
    reviewCalls: [] as Record<string, unknown>[],
    delivered: [] as Record<string, unknown>[],
    attempts: [
      { ...base, id: 4, word_id: words[2].id, typed: 'dog', correct: true, mistakes: 0, created_at: `${day}T08:01:00Z` },
      { ...base, id: 3, word_id: words[2].id, typed: 'do', correct: false, mistakes: 1 },
      { ...base, id: 2, word_id: words[1].id, typed: 'book', correct: true, mistakes: 0, hints: 1 },
      { ...base, id: 1, word_id: words[0].id, typed: 'cat', correct: true, mistakes: 1 },
    ],
    failReview: false,
  };
}

async function fixture(page: Page, role: 'student' | 'teacher', data: ReturnType<typeof state>) {
  const id = role === 'student' ? userId : teacherId;
  const user = { id, aud: 'authenticated', role: 'authenticated', app_metadata: { role }, user_metadata: {}, created_at: `${day}T00:00:00Z` };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: id, role: 'authenticated', app_metadata: { role }, exp: expires })}.test-signature`;
  await page.addInitScript(session => {
    localStorage.setItem('tasmee3-auth', JSON.stringify(session));
    localStorage.setItem('tasmee3-muted', 'true');
  }, { access_token: token, refresh_token: 'test-refresh', expires_in: 3600, expires_at: expires, token_type: 'bearer', user });
  await page.route('https://student-test.supabase.co/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let body: unknown = []; let status = 200;
    const latest = new Map<string, typeof data.attempts[number]>();
    for (const attempt of data.attempts) if (!latest.has(attempt.word_id)) latest.set(attempt.word_id, attempt);
    const difficult = [...latest.values()].filter(item => !item.correct || item.mistakes || item.hints)
      .map(item => ({ assignment_id: assignmentId, word_id: item.word_id }));
    if (path === '/auth/v1/user') body = user;
    else if (path.endsWith('/profiles')) body = { id, role, display_name: role === 'student' ? 'نور' : 'المعلّمة', status: 'active', created_at: user.created_at };
    else if (path.endsWith('/classes')) body = [{ id: classId, name: 'فصل المراجعة' }];
    else if (path.endsWith('/students')) body = { id: studentId, auth_user_id: userId, class_id: classId, display_name: 'نور', avatar: 'cat' };
    else if (path.endsWith('/assignments')) body = assignments;
    else if (path.endsWith('/attempts')) body = data.attempts;
    else if (path.endsWith('/student_settings')) body = [{ strict_arabic: false }];
    else if (path.endsWith('/student_difficult_words')) body = difficult;
    else if (path.endsWith('/difficult_word_reviews')) body = data.requests;
    else if (path.endsWith('/request_difficult_word_review')) {
      data.reviewCalls.push(route.request().postDataJSON());
      if (data.failReview) { status = 403; body = { message: 'Forbidden' }; }
      else {
        data.requests = difficult.length ? [{ assignment_id: assignmentId, word_ids: difficult.map(item => item.word_id), requested_at: new Date().toISOString() }] : [];
        body = { words: difficult.length, assignments: difficult.length ? 1 : 0 };
      }
    } else if (path.endsWith('/submit_attempt')) {
      const input = route.request().postDataJSON(); data.delivered.push(input);
      data.attempts.unshift({ id: 100 + data.delivered.length, student_id: studentId, assignment_id: assignmentId,
        mode: input.p_mode, word_id: input.p_word_id, typed: input.p_typed, correct: input.p_correct,
        mistakes: input.p_mistakes, hints: input.p_hints, ms: input.p_ms, created_at: new Date().toISOString() });
      if (input.p_correct && !input.p_mistakes && !input.p_hints) data.requests = data.requests
        .map(request => ({ ...request, word_ids: request.word_ids.filter(word => word !== input.p_word_id) }))
        .filter(request => request.word_ids.length);
      body = data.delivered.length;
    } else if (path.endsWith('/report_practice_progress')) body = null;
    else if (path.endsWith('/teacher_results')) body = {
      class: { id: classId, name: 'فصل المراجعة', strict_arabic: false },
      students: [{ id: studentId, display_name: 'نور', avatar: 'cat', archived: false }], words,
      attempts: data.attempts, total_attempts: data.attempts.length, truncated: false,
      summary: { attempts: data.attempts.length, correct: 3, participants: 1, total_ms: 4000 },
    };
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body),
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' } });
  });
}

test('teacher requests a personal review and student completes only the latest difficult words', async ({ page, browser }) => {
  const data = state();
  await page.setViewportSize({ width: 1280, height: 960 });
  await fixture(page, 'teacher', data);
  await page.goto(`/teacher/results/${classId}/students/${studentId}`);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'إعادة تدريب الكلمات الصعبة', exact: true }).click();
  await expect(dialog.getByRole('status').filter({ hasText: 'تم تجهيز 2 كلمة' })).toBeVisible();
  expect(data.reviewCalls).toEqual([{ p_student_id: studentId }]);
  await dialog.evaluate(element => { element.scrollTop = 0; });
  await page.screenshot({ path: 'docs/reports/img/difficult-review-teacher.png' });
  const studentContext = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 393, height: 851 } });
  try {
    const student = await studentContext.newPage();
    await fixture(student, 'student', data);
    await student.goto('/student');
    await expect(student.getByText('🌱 المعلّمة اختارت لك مراجعة الكلمات دي')).toBeVisible();
    await student.getByRole('link', { name: 'إعادة تدريب الكلمات الصعبة', exact: true }).click();
    await expect(student.getByLabel('الكلمة 1 من 2')).toBeVisible();
    await student.screenshot({ path: 'docs/reports/img/difficult-review-student-mobile.png', fullPage: true });
    for (const [index, answer] of ['cat', 'book'].entries()) {
      await expect(student.getByLabel(`الكلمة ${index + 1} من 2`)).toBeVisible();
      await student.getByLabel('إجابتك', { exact: true }).fill(answer);
      await student.getByRole('button', { name: /الكلمة اللي بعدها/ }).click();
    }
    await expect(student.getByRole('heading', { name: /عاش يا بطل/ })).toBeVisible();
    await expect.poll(() => data.delivered.length).toBe(2);
    expect(data.delivered.map(attempt => attempt.p_word_id)).toEqual([words[0].id, words[1].id]);
    await expect(student.getByRole('button', { name: 'إعادة تدريب الكلمات الصعبة', exact: true })).toHaveCount(0);
    await student.getByRole('link', { name: 'دروسي', exact: true }).last().click();
    await expect(student.getByRole('link', { name: 'إعادة تدريب الكلمات الصعبة', exact: true })).toHaveCount(0);
    await expect(student.getByText('🌱 المعلّمة اختارت لك مراجعة الكلمات دي')).toHaveCount(0);
    expect(await student.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await studentContext.close(); }
});

test('teacher can retry a failed review request without reporting a false success', async ({ page }) => {
  const data = state(); data.failReview = true;
  await fixture(page, 'teacher', data);
  await page.goto(`/teacher/results/${classId}/students/${studentId}`);
  const dialog = page.getByRole('dialog');
  const button = dialog.getByRole('button', { name: 'إعادة تدريب الكلمات الصعبة', exact: true });
  await button.click();
  await expect(dialog.getByRole('alert')).toContainText('تعذر إرسال تدريب الكلمات الصعبة');
  await expect(button).toBeEnabled();
  data.failReview = false;
  await button.click();
  await expect(dialog.getByRole('status').filter({ hasText: 'تم تجهيز 2 كلمة' })).toBeVisible();
});

test('parent report previews student metrics, copies text, and falls back from unavailable sharing', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); });
  await fixture(page, 'teacher', state());
  await page.goto(`/teacher/results/${classId}/students/${studentId}`);
  const dialog = page.getByRole('dialog');
  const preview = dialog.getByRole('textbox', { name: 'نص تقرير ولي الأمر' });
  const report = await preview.inputValue();
  expect(report).toContain('نور');
  expect(report).toContain('75%');
  expect(report).toContain('cat');
  expect(report).toContain('book');
  expect(report).not.toContain('test-refresh');
  expect(report).not.toContain('http');
  await dialog.getByRole('button', { name: 'نسخ تقرير ولي الأمر', exact: true }).click();
  await expect(dialog.getByRole('status').filter({ hasText: 'تم نسخ تقرير ولي الأمر.' })).toBeVisible();
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe(report);
  await dialog.getByRole('button', { name: 'مشاركة تقرير ولي الأمر', exact: true }).click();
  await expect(dialog.getByRole('status').filter({ hasText: 'المشاركة غير متاحة حاليًا' })).toBeVisible();
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe(report);
  await page.setViewportSize({ width: 393, height: 851 });
  await dialog.getByRole('region', { name: 'تقرير مختصر لولي الأمر' }).evaluate(element => element.scrollIntoView({ block: 'start' }));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'docs/reports/img/parent-report-mobile.png' });
});

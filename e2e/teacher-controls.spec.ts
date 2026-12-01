import { expect, test, type Page } from '@playwright/test';

const teacherId = 'a1111111-1111-4111-8111-111111111111';
const lessonId = 'b2222222-2222-4222-8222-222222222222';
const wordId = 'c3333333-3333-4333-8333-333333333333';
const imageUrl = 'https://lesson-media.example.invalid/book.png';
const audioUrl = 'https://lesson-media.example.invalid/book.mp3';

interface SavedLesson {
  p_title: string;
  p_description: string;
  p_settings: Record<string, unknown>;
  p_words: Array<Record<string, unknown>>;
}

async function teacherControlsFixture(page: Page) {
  const createdAt = new Date().toISOString();
  const user = { id: teacherId, aud: 'authenticated', role: 'authenticated', email: 'teacher@example.invalid',
    app_metadata: { role: 'teacher' }, user_metadata: {}, created_at: createdAt };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: teacherId, app_metadata: { role: 'teacher' }, role: 'authenticated', exp: expires })}.test-signature`;
  await page.addInitScript(session => localStorage.setItem('tasmee3-auth', JSON.stringify(session)), {
    access_token: token, refresh_token: 'test-refresh-token', expires_in: 3600, expires_at: expires, token_type: 'bearer', user,
  });
  let saved: SavedLesson | undefined;
  const writes: SavedLesson[] = [];
  const uploads: { contentType: string | undefined; bytes: number; body: string }[] = [];
  const originalWord = { id: wordId, lesson_id: lessonId, text: 'كتاب', lang: 'ar', hint: '', emoji: '',
    image_path: null, audio_path: null, pos: 0, archived: false };
  await page.route('https://lesson-media.example.invalid/**', route => route.fulfill({
    status: 200, contentType: route.request().url().endsWith('.png') ? 'image/svg+xml' : 'audio/mpeg',
    body: route.request().url().endsWith('.png')
      ? '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="110" viewBox="0 0 140 110"><rect width="140" height="110" rx="16" fill="#eef2ff"/><path d="M70 28C48 18 24 26 24 26v58s24-7 46 3c22-10 46-3 46-3V26s-24-8-46 2Z" fill="#818cf8" stroke="#4f46e5" stroke-width="3"/><path d="M70 28v59M35 38l23 2M35 48l23 2M82 40l23-2M82 50l23-2" stroke="white" stroke-width="3"/></svg>'
      : Buffer.from('mock-recorded-word'),
  }));
  await page.route('https://student-test.supabase.co/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    let body: unknown = [];
    if (url.pathname.endsWith('/profiles')) body = { id: teacherId, role: 'teacher', display_name: 'معلّمة الفصل', status: 'active', created_at: createdAt };
    else if (url.pathname === '/auth/v1/user') body = user;
    else if (url.pathname.endsWith('/save_lesson')) {
      saved = request.postDataJSON() as SavedLesson;
      writes.push(saved);
      body = lessonId;
    } else if (url.pathname.endsWith('/lessons')) {
      const lesson = { id: lessonId, title: saved?.p_title ?? 'أدوات المدرسة', description: saved?.p_description ?? '',
        practice_settings: saved?.p_settings ?? {}, owner_id: teacherId, is_template: false, template_published: false, created_at: createdAt };
      body = url.searchParams.has('id') ? lesson : url.searchParams.get('is_template') === 'eq.true' ? [] : [lesson];
    } else if (url.pathname.endsWith('/words')) body = saved ? saved.p_words.map(word => ({ ...originalWord, ...word })) : [originalWord];
    else if (url.pathname.startsWith('/storage/v1/object/word-media/') && request.method() === 'POST') {
      uploads.push({ contentType: request.headers()['content-type'], bytes: request.postDataBuffer()?.length ?? 0,
        body: request.postDataBuffer()?.toString('utf8') ?? '' });
      body = { Key: url.pathname.replace('/storage/v1/object/', '') };
    }
    await route.fulfill({ status: 200, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' },
      body: JSON.stringify(body) });
  });
  return { writes, uploads };
}

test('teacher saves optional media and assistance settings, then reloads the same word identity', async ({ page }) => {
  const { writes } = await teacherControlsFixture(page);
  await page.goto(`/teacher/lessons/${lessonId}`);
  await expect(page.getByLabel('الكلمة 1', { exact: true })).toHaveValue('كتاب');
  await page.getByLabel('عنوان الدرس', { exact: true }).fill('أدوات المدرسة — تدريب مرن');
  await page.getByLabel('حروف أختارها بالإضافة لحروف الإجابة', { exact: true }).check();
  await page.getByLabel('اكتبي الحروف الإضافية', { exact: true }).fill('ابتمس');
  await page.getByLabel('عدد التلميحات لكل كلمة', { exact: true }).fill('2');
  await page.getByLabel('السماح بإجابة الميكروفون', { exact: true }).uncheck();
  await page.getByLabel('نطق الكلمة تلقائيًا', { exact: false }).uncheck();
  await page.getByLabel('رابط الصورة 1', { exact: true }).fill(imageUrl);
  await page.getByLabel('رابط الصوت 1', { exact: true }).fill(audioUrl);
  await expect(page.getByLabel('وصف أو تعليمات (اختياري)', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('رمز الكلمة 1', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('التلميح 1', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'حفظ الدرس والكلمات', exact: true }).click();
  await expect(page).toHaveURL(/\/teacher\/lessons$/);
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ p_description: '',
    p_settings: { letter_mode: 'custom', custom_letters: 'ابتمس', hint_limit: 2, allow_microphone: false, auto_play_audio: false },
    p_words: [{ id: wordId, emoji: '', hint: '', image_path: imageUrl, audio_path: audioUrl }] });
  await page.goto(`/teacher/lessons/${lessonId}`);
  await expect(page.getByLabel('رابط الصوت 1', { exact: true })).toHaveValue(audioUrl);
  await expect(page.getByLabel('حروف أختارها بالإضافة لحروف الإجابة', { exact: true })).toBeChecked();
  await expect(page.getByLabel('السماح بإجابة الميكروفون', { exact: true })).not.toBeChecked();
  await expect(page.getByRole('img', { name: 'معاينة صورة كتاب', exact: true })).toBeVisible();
  await page.screenshot({ path: 'docs/reports/img/teacher-controls-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 393, height: 851 });
  await expect(page.getByLabel('رابط الصورة 1', { exact: true })).toHaveValue(imageUrl);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'docs/reports/img/teacher-controls-mobile.png', fullPage: true });
});

test('teacher records a word, uploads the recording, and releases the microphone', async ({ page }) => {
  const { uploads } = await teacherControlsFixture(page);
  await page.addInitScript(() => {
    const state = { stopped: 0, streamsRequested: 0 };
    Object.assign(window, { __teacherVoiceTest: state });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
      getUserMedia: async () => {
        state.streamsRequested++;
        return { getTracks: () => [{ stop: () => { state.stopped++; } }] };
      },
    } });
    class FakeMediaRecorder {
      static isTypeSupported(type: string) { return type.startsWith('audio/webm'); }
      state = 'inactive';
      mimeType = 'audio/webm;codecs=opus';
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() { this.state = 'recording'; }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['teacher-voice-test'], { type: this.mimeType }) });
        this.onstop?.();
      }
    }
    Object.assign(window, { MediaRecorder: FakeMediaRecorder });
  });
  await page.goto(`/teacher/lessons/${lessonId}`);
  await page.getByRole('button', { name: 'تسجيل صوتي', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'جاري التسجيل' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'حفظ الدرس والكلمات', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'إيقاف وحفظ التسجيل', exact: true }).click();
  await expect.poll(() => uploads.length).toBe(1);
  expect(uploads[0].bytes).toBeGreaterThan(0);
  expect(uploads[0].contentType).toContain('multipart/form-data');
  expect(uploads[0].body).toContain('Content-Type: audio/webm');
  expect(uploads[0].body).toContain('teacher-voice-test');
  await expect(page.getByLabel('رابط الصوت 1', { exact: true })).toHaveValue(new RegExp(`^${teacherId}/.+\\.webm$`));
  await expect(page.getByRole('button', { name: 'حفظ الدرس والكلمات', exact: true })).toBeEnabled();
  expect(await page.evaluate(() => (window as unknown as { __teacherVoiceTest: { stopped: number } }).__teacherVoiceTest.stopped)).toBe(1);
});

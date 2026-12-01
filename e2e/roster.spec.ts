import {expect,test,type Page} from '@playwright/test';
import {adminFixture,loginAdminFixture,teacherId,classId,studentId} from './admin-fixtures';

test('teacher creates and replaces PIN cards and shares a class link', async ({page}) => {
  await adminFixture(page,'teacher');
  await page.addInitScript(() => Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    writeText: async (value:string) => sessionStorage.setItem('test-copied-link',value),
  }}));
  const requests: Record<string,unknown>[] = [];
  await page.route(/\/rest\/v1\/(classes|students|feature_flags)(\?|$)/,async route => {
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith('/classes') ? {id:classId,owner_id:teacherId,name:'فصل القراءة',code:'ABC234',
      join_open:true,roster_visible:true,strict_arabic:false,archived:false,created_at:'2026-12-01T00:00:00Z'}
      : path.endsWith('/students') ? [{id:studentId,display_name:'نور',avatar:'cat',failed_attempts:0,archived:false,created_at:'2026-12-01T00:00:00Z'}] : [];
    await route.fulfill({json:data,headers:{'access-control-allow-origin':'*'}});
  });
  await page.route('**/functions/v1/teacher-roster-create',async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}}); return;
    }
    const body = route.request().postDataJSON(); requests.push(body);
    await route.fulfill({json:{success:true,students:[{id:studentId,name:'نور',avatar:'cat',loginPin:body.action==='reset_pin'?'0567':'0123'}]},
      headers:{'access-control-allow-origin':'*'}});
  });
  await loginAdminFixture(page);
  await page.goto(`/teacher/classes/${classId}`);
  await expect(page.getByRole('button',{name:'نسخ رابط دخول الطلاب'})).toBeVisible();
  await page.getByRole('button',{name:'نسخ رابط دخول الطلاب'}).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('test-copied-link')))
    .toBe('http://127.0.0.1:4173/student/login?classCode=ABC234');
  await page.getByRole('button',{name:'إضافة طلاب',exact:true}).click();
  await page.getByRole('textbox').fill('نور');
  await page.getByRole('button',{name:'إضافة الطلاب وطباعة أرقام الدخول'}).click();
  let cards = page.getByRole('dialog');
  await expect(cards.getByRole('heading',{name:'نور'})).toBeVisible();
  await expect(cards.getByText('0123',{exact:true})).toBeVisible();
  await expect(cards.getByText(/student\/login\?classCode=ABC234/)).toBeVisible();
  await page.screenshot({path:'docs/reports/img/auth-simple-student-cards.png',fullPage:true});
  expect(requests[0]).toEqual({classId,names:['نور']});
  await page.keyboard.press('Escape');
  await expect(cards).toHaveCount(0);
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'رقم دخول جديد',exact:true}).click();
  cards = page.getByRole('dialog');
  await expect(cards.getByText('0567',{exact:true})).toBeVisible();
  expect(requests[1]).toEqual({classId,action:'reset_pin',studentId});
});

async function persistedCodesFixture(page: Page, options: { empty?: boolean; legacy?: boolean; error?: boolean } = {}) {
  await adminFixture(page, 'teacher');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async (value: string) => sessionStorage.setItem('test-copied-codes', value),
    } });
    window.print = () => sessionStorage.setItem('test-print-count', String(Number(sessionStorage.getItem('test-print-count') ?? '0') + 1));
  });
  const cards = options.empty ? [] : [
    { id: studentId, name: 'نور', avatar: 'cat', loginPin: '0123' },
    { id: 'a8888888-8888-4888-8888-888888888888', name: 'مريم', avatar: 'fox', loginPin: options.legacy ? null : '0456' },
  ];
  const requests: Record<string, unknown>[] = [];
  const mutations: Record<string, unknown>[] = [];
  await page.route(/\/rest\/v1\/(classes|students|feature_flags)(\?|$)/, async route => {
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith('/classes') ? {
      id: classId, owner_id: teacherId, name: 'فصل القراءة', code: 'ABC234', join_open: true,
      roster_visible: true, strict_arabic: false, archived: false, created_at: '2026-12-01T00:00:00Z',
    } : path.endsWith('/students') ? cards.map(card => ({
      id: card.id, display_name: card.name, avatar: card.avatar, failed_attempts: 0, archived: false,
      class_id: classId, auth_user_id: null, locked_until: null, created_at: '2026-12-01T00:00:00Z',
    })) : [];
    await route.fulfill({ json: data, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('**/functions/v1/teacher-roster-create', async route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'cache-control': 'no-store' };
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers }); return;
    }
    const request = route.request().postDataJSON() as Record<string, unknown>;
    requests.push(request);
    if (request.action !== 'list_login_cards') {
      mutations.push(request);
      await route.fulfill({ status: 400, json: { error: 'Unexpected mutation in read-only codes flow' }, headers }); return;
    }
    await route.fulfill(options.error ? {
      status: 503, json: { error: 'تعذّر تحميل أكواد الدخول. حاول تاني.', code: 'login_cards_unavailable' }, headers,
    } : {
      json: { success: true, students: cards, classCode: 'ABC234', className: 'فصل القراءة' }, headers,
    });
  });
  await loginAdminFixture(page);
  await page.goto(`/teacher/classes/${classId}`);
  return { requests, mutations };
}

async function openCodes(page: Page) {
  await page.getByRole('tab', { name: 'أكواد الدخول', exact: true }).click();
  return page.getByRole('tabpanel', { name: 'أكواد الدخول', exact: true });
}

test('teacher reopens stored login codes after reload and copies them without changing any PIN', async ({ page }) => {
  const { requests, mutations } = await persistedCodesFixture(page);
  let panel = await openCodes(page);
  await expect(panel.getByText('0123', { exact: true })).toBeVisible();
  await expect(panel.getByText('0456', { exact: true })).toBeVisible();
  await expect(panel.getByRole('article', { name: 'بطاقة دخول نور', exact: true })).toBeVisible();
  await expect(panel.getByRole('article', { name: 'بطاقة دخول مريم', exact: true })).toBeVisible();
  await expect(page.getByText('ABC234', { exact: true }).first()).toBeVisible();
  expect(requests[0]).toEqual({ classId, action: 'list_login_cards' });
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('0123');

  await panel.getByRole('button', { name: 'نسخ كود نور', exact: true }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('test-copied-codes'))).toContain('0123');
  const copiedOne = await page.evaluate(() => sessionStorage.getItem('test-copied-codes'));
  expect(copiedOne).toContain('نور');
  expect(copiedOne).toContain('classCode=ABC234');
  await panel.getByRole('button', { name: 'نسخ كل الأكواد', exact: true }).click();
  const copiedAll = await page.evaluate(() => sessionStorage.getItem('test-copied-codes'));
  expect(copiedAll).toContain('نور'); expect(copiedAll).toContain('0123');
  expect(copiedAll).toContain('مريم'); expect(copiedAll).toContain('0456');

  await page.reload();
  panel = await openCodes(page);
  await expect(panel.getByText('0123', { exact: true })).toBeVisible();
  await expect(panel.getByText('0456', { exact: true })).toBeVisible();
  expect(requests.length).toBeGreaterThanOrEqual(2);
  expect(requests.every(request => request.action === 'list_login_cards')).toBe(true);
  expect(mutations).toHaveLength(0);
});

test('teacher prints all stored student cards without resetting their numbers', async ({ page }) => {
  const { mutations } = await persistedCodesFixture(page);
  const panel = await openCodes(page);
  await expect(panel.getByText('0456', { exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'طباعة كل البطاقات', exact: true }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('test-print-count'))).toBe('1');
  await page.emulateMedia({ media: 'print' });
  const printed = page.getByRole('region', { name: 'بطاقات دخول الطلاب للطباعة', exact: true });
  await expect(printed.getByText('0123', { exact: true })).toBeVisible();
  await expect(printed.getByText('0456', { exact: true })).toBeVisible();
  await expect(printed.locator('article')).toHaveCount(2);
  await expect(page.locator('#root')).toBeHidden();
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const pageBoxes = [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\]/g)]
    .map(match => match.slice(1).map(Number));
  expect(pageBoxes.length, 'PDF must declare at least one page size').toBeGreaterThan(0);
  const pointsPerMillimeter = 72 / 25.4;
  for (const [index, [x0, y0, x1, y1]] of pageBoxes.entries()) {
    // Chromium rounds CSS millimeters to device pixels; allow less than half a PDF point.
    expect(x1 - x0, `PDF page ${index + 1} must be A4 portrait width`).toBeCloseTo(210 * pointsPerMillimeter, 0);
    expect(y1 - y0, `PDF page ${index + 1} must be A4 portrait height`).toBeCloseTo(297 * pointsPerMillimeter, 0);
  }
  await page.screenshot({ path: 'docs/reports/img/student-codes-print.png', fullPage: true });
  expect(mutations).toHaveLength(0);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('.student-login-print')).toHaveCount(0);
});

test('legacy students are clearly marked without generating replacement codes', async ({ page }) => {
  const { requests, mutations } = await persistedCodesFixture(page, { legacy: true });
  const panel = await openCodes(page);
  await expect(panel.getByText('0123', { exact: true })).toBeVisible();
  await expect(panel.getByText('غير محفوظ للعرض', { exact: true })).toBeVisible();
  await expect(panel.getByText('null', { exact: true })).toHaveCount(0);
  await expect(panel.getByRole('article', { name: 'بطاقة دخول مريم', exact: true }).getByRole('button', { name: 'رقم دخول جديد', exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'نسخ كل الأكواد', exact: true }).click();
  const copied = await page.evaluate(() => sessionStorage.getItem('test-copied-codes'));
  expect(copied).toContain('0123');
  expect(copied).not.toContain('null'); expect(copied).not.toContain('undefined');
  expect(requests.every(request => request.action === 'list_login_cards')).toBe(true);
  expect(mutations).toHaveLength(0);
});

test('an empty class offers no printable or copyable fake cards', async ({ page }) => {
  const { mutations } = await persistedCodesFixture(page, { empty: true });
  const panel = await openCodes(page);
  await expect(panel.getByText('لا يوجد طلاب في الفصل حتى الآن.', { exact: true })).toBeVisible();
  await expect(panel.getByText('0123', { exact: true })).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'نسخ كل الأكواد', exact: true })).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'طباعة كل البطاقات', exact: true })).toBeDisabled();
  expect(mutations).toHaveLength(0);
});

test('code loading failure never creates or resets student accounts', async ({ page }) => {
  const { requests, mutations } = await persistedCodesFixture(page, { error: true });
  const panel = await openCodes(page);
  await expect(panel.getByRole('alert')).toBeVisible();
  await expect(panel.getByText('0123', { exact: true })).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'نسخ كل الأكواد', exact: true })).toBeDisabled();
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.every(request => request.action === 'list_login_cards')).toBe(true);
  expect(mutations).toHaveLength(0);
});

test('stored login codes remain readable on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 851 });
  await persistedCodesFixture(page);
  const panel = await openCodes(page);
  await expect(panel.getByText('0123', { exact: true })).toBeVisible();
  await expect(panel.getByText('0456', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'docs/reports/img/student-codes-mobile.png', fullPage: true });
});

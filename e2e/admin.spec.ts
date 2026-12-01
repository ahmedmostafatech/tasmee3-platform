import { expect, test } from '@playwright/test';
import { adminFixture, adminPages, loginAdminFixture, openVerifiedAdmin, teacherId } from './admin-fixtures';

for (const entry of adminPages) {
  test(`verified administrator can view ${entry.file}`, async ({ page }) => {
    const { reads } = await openVerifiedAdmin(page, entry.path);
    await expect(page.getByRole('heading', { name: entry.heading, exact: true })).toBeVisible();
    await expect.poll(() => reads.some(request => request.p_section === entry.section)).toBe(true);
    await expect(page.getByText('جاري تحميل البيانات…', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
    if (entry.section === 'overview') {
      await expect(page.getByRole('img', { name: 'رسم عدد المحاولات لكل يوم' })).toBeVisible();
      await expect(page.getByText('17', { exact: true })).toBeVisible();
      await expect(page.getByText('81', { exact: true })).toBeVisible();
    }
    await page.screenshot({ path: `docs/reports/img/phase-4-admin-${entry.file}.png`, fullPage: true });
  });
}

test('aal1 administrator cannot fetch admin data until TOTP verification succeeds', async ({ page }) => {
  const { reads } = await adminFixture(page, 'super_admin', 'aal1');
  await loginAdminFixture(page);
  await expect(page.getByRole('heading', { name: 'تأمين حساب الإدارة' })).toBeVisible();
  await expect(page.getByLabel('رمز تطبيق المصادقة', { exact: true })).toBeVisible();
  expect(reads).toHaveLength(0);
  await page.screenshot({ path: 'docs/reports/img/phase-4-admin-mfa-gate.png', fullPage: true });
  await page.getByLabel('رمز تطبيق المصادقة', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'تأكيد ودخول الإدارة', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'نظرة عامة', exact: true })).toBeVisible();
  await expect.poll(() => reads.some(request => request.p_section === 'overview')).toBe(true);
});

test('a rejected TOTP code leaves the admin gate closed and a fresh code can recover', async ({page}) => {
  const {reads} = await adminFixture(page,'super_admin','aal1');
  let rejected = false;
  await page.route('**/auth/v1/factors/*/verify',async route => {
    if (!rejected && route.request().method() === 'POST') {
      rejected = true;
      await route.fulfill({status:422,json:{code:'mfa_verification_failed',msg:'Invalid TOTP code'},headers:{'access-control-allow-origin':'*'}});
    } else await route.fallback();
  });
  await loginAdminFixture(page);
  await page.getByLabel('رمز تطبيق المصادقة',{exact:true}).fill('111111');
  await page.getByRole('button',{name:'تأكيد ودخول الإدارة',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('انتظر رمزًا جديدًا');
  expect(reads).toHaveLength(0);
  await expect(page.getByLabel('رمز تطبيق المصادقة',{exact:true})).toHaveValue('');
  await page.getByLabel('رمز تطبيق المصادقة',{exact:true}).fill('123456');
  await page.getByRole('button',{name:'تأكيد ودخول الإدارة',exact:true}).click();
  await expect(page.getByRole('heading',{name:'نظرة عامة',exact:true})).toBeVisible();
});

for (const scenario of [
  {code:'admin_role_required',status:403,text:'الحساب مش مسؤول منصة'},
  {code:'profile_unavailable',status:503,text:'تعذّر قراءة سجل الحساب'},
]) test(`teacher creation diagnoses ${scenario.code} without mislabeling it as MFA`,async ({page}) => {
  await openVerifiedAdmin(page,'/admin/teachers');
  await page.route('**/functions/v1/admin-teacher-invite',async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});return;
    }
    await route.fulfill({status:scenario.status,json:{code:scenario.code,error:'private internal detail'},headers:{'access-control-allow-origin':'*'}});
  });
  await page.getByRole('button',{name:'إضافة معلّم',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('اسم المعلّم',{exact:true}).fill('حساب اختبار');
  await dialog.getByLabel('البريد الإلكتروني',{exact:true}).fill('test-teacher@example.invalid');
  await dialog.getByLabel('كلمة المرور (10 أحرف على الأقل)',{exact:true}).fill('test-only-password');
  await dialog.getByRole('button',{name:'إنشاء الحساب',exact:true}).click();
  await expect(dialog.getByRole('alert')).toContainText(scenario.text);
  await expect(dialog.getByRole('alert')).not.toContainText('private internal detail');
  await expect(dialog.getByRole('alert')).not.toContainText('أكد تسجيل الدخول بخطوتين');
});

for (const role of ['student', 'teacher'] as const) {
  test(`${role} is rejected from every administrator route before admin reads`, async ({ page }) => {
    const { reads } = await adminFixture(page, role);
    await loginAdminFixture(page);
    for (const entry of adminPages) {
      await page.goto(entry.path);
      await expect(page).not.toHaveURL(/\/admin(?:\/|$)/);
    }
    expect(reads).toHaveLength(0);
  });
}

test('administrator creates a teacher with email and password without activation mail', async ({ page }) => {
  const { mutations } = await openVerifiedAdmin(page, '/admin/teachers');
  await page.getByRole('button', { name: 'إضافة معلّم', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('اسم المعلّم', { exact: true }).fill('مدرّس جديد');
  await dialog.getByLabel('البريد الإلكتروني', { exact: true }).fill('new-teacher@example.invalid');
  await dialog.getByLabel('كلمة المرور (10 أحرف على الأقل)', { exact: true }).fill('test-only-teacher-password');
  await page.screenshot({path:'docs/reports/img/auth-simple-teacher-account.png',fullPage:true});
  await dialog.getByRole('button', { name: 'إنشاء الحساب', exact: true }).click();
  await expect.poll(() => mutations.length).toBe(1);
  expect(mutations[0]).toEqual({ endpoint: 'admin-teacher-invite', body: {
    email: 'new-teacher@example.invalid', displayName: 'مدرّس جديد', password: 'test-only-teacher-password',
  } });
  await expect(page.getByText('تم إنشاء حساب المعلّم. شاركه بيانات الدخول التي أدخلتها.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'تفعيل', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'إعادة الدعوة', exact: true })).toHaveCount(0);
});

test('administrator changes teacher password without an email step', async ({ page }) => {
  const { mutations } = await openVerifiedAdmin(page, '/admin/teachers');
  await page.getByRole('button', { name: 'كلمة المرور', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('كلمة المرور الجديدة', { exact: true }).fill('test-only-new-password');
  await dialog.getByRole('button', { name: 'حفظ كلمة المرور', exact: true }).click();
  await expect.poll(() => mutations.length).toBe(1);
  expect(mutations[0]).toEqual({ endpoint: 'admin-user-manage', body: {
    action: 'set_password', targetUserId: teacherId, password: 'test-only-new-password',
  } });
  await expect(page.getByText('تم تغيير كلمة المرور. شاركها مع المعلّم.')).toBeVisible();
});

test('teacher deletion requires the exact typed name and sends its confirmation', async ({ page }) => {
  const { mutations } = await openVerifiedAdmin(page, '/admin/teachers');
  await page.getByRole('button', { name: 'حذف', exact: true }).click();
  const confirmation = page.getByRole('dialog');
  const submit = confirmation.getByRole('button', { name: 'تأكيد العملية', exact: true });
  await expect(submit).toBeDisabled();
  await confirmation.getByLabel('للتأكيد اكتب:', { exact: false }).fill('اسم آخر');
  await expect(submit).toBeDisabled();
  expect(mutations).toHaveLength(0);
  await confirmation.getByLabel('للتأكيد اكتب:', { exact: false }).fill('معلّم تجريبي');
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect.poll(() => mutations.length).toBe(1);
  expect(mutations[0]).toEqual({ endpoint: 'admin-user-manage', body: { action: 'delete', targetUserId: teacherId, confirmation: 'معلّم تجريبي' } });
});

test('platform settings use the audited mutation and the audit page renders the saved event', async ({ page }) => {
  const { mutations } = await openVerifiedAdmin(page, '/admin/settings');
  await page.getByLabel('الاحتفاظ بنتائج الفصول المؤرشفة بالأيام', { exact: true }).fill('90');
  await page.getByLabel('نص التواصل مع الدعم للمعلّمين', { exact: true }).fill('تواصل مع المدرسة للتفعيل');
  await page.getByRole('button', { name: 'حفظ الإعدادات', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'تم حفظ الإعدادات وتسجيل التغيير.' })).toBeVisible();
  expect(mutations).toHaveLength(1);
  expect(mutations[0].endpoint).toBe('admin_mutate');
  expect(mutations[0].body).toMatchObject({ p_action: 'save_settings', p_target_id: null, p_confirmation: null,
    p_payload: { flags: expect.arrayContaining([
      { key: 'retention_days', enabled: true, meta: { value: 90 } },
      { key: 'support_contact', enabled: true, meta: { text: 'تواصل مع المدرسة للتفعيل' } },
    ]) } });
  await page.goto('/admin/audit');
  await expect(page.getByRole('cell', { name: 'save_settings', exact: true })).toBeVisible();
});

test('administrator can review global words and emoji', async ({ page }) => {
  const { reads } = await openVerifiedAdmin(page, '/admin/content');
  await page.getByRole('button', { name: 'مراجعة الكلمات', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'family', exact: true })).toBeVisible();
  await expect.poll(() => reads.some(request => request.p_section === 'words')).toBe(true);
  await page.screenshot({ path: 'docs/reports/img/phase-4-admin-words.png', fullPage: true });
});

import {expect,test} from '@playwright/test';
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

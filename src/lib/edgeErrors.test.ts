import {describe,expect,it} from 'vitest';
import {edgeErrorMessage} from './edgeErrors';
const error = (status:number,body:unknown) => ({context:new Response(JSON.stringify(body),{status})});

describe('Edge error diagnosis',()=>{
  it('does not misdiagnose an arbitrary forbidden response as MFA',async()=>{
    const message = await edgeErrorMessage(error(403,{error:'Forbidden'}),'fallback');
    expect(message).toContain('لا يحدد');
    expect(message).not.toContain('أكد تسجيل الدخول بخطوتين');
  });
  it('uses the MFA instruction only when the server explicitly identifies MFA',async()=>{
    expect(await edgeErrorMessage(error(403,{code:'mfa_required'}),'fallback')).toContain('محتاجة تحقق بخطوتين');
  });
  it('preserves the distinction between an inactive account and a broken profile lookup',async()=>{
    expect(await edgeErrorMessage(error(403,{code:'staff_inactive'}),'fallback')).toContain('غير نشط');
    const message=await edgeErrorMessage(error(503,{code:'profile_unavailable',database_code:'42501',error:'private SQL detail'}),'fallback');
    expect(message).toContain('42501'); expect(message).toContain('سجل الحساب'); expect(message).not.toContain('private');
  });
  it('does not print arbitrary database data and leaves the response readable for diagnostics',async()=>{
    const source=error(503,{code:'profile_unavailable',database_code:'secret-or-sql'});
    expect(await edgeErrorMessage(source,'fallback')).not.toContain('secret-or-sql');
    expect(await source.context.json()).toHaveProperty('code','profile_unavailable');
  });
  it('handles invalid or empty gateway bodies and network errors',async()=>{
    expect(await edgeErrorMessage({context:new Response('gateway unavailable',{status:503})},'fallback')).toBe('fallback');
    expect(await edgeErrorMessage(error(403,null),'fallback')).toContain('الطلب اترفض');
    expect(await edgeErrorMessage(new Error('private network error'),'fallback')).toBe('fallback');
  });
});

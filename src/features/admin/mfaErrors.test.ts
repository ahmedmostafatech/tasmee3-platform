import {expect,it} from 'vitest';
import {mfaErrorMessage} from './mfaErrors';
it('distinguishes a disabled TOTP service from a failed code',()=>{
  expect(mfaErrorMessage({code:'mfa_totp_verify_not_enabled'})).toContain('مش مفعّل');
  expect(mfaErrorMessage({code:'mfa_verification_failed'})).toContain('رمزًا جديدًا');
});
it('gives specific next steps for a missing factor and rate limit without showing raw errors',()=>{
  expect(mfaErrorMessage({code:'mfa_factor_not_found'})).toContain('غير موجود');
  expect(mfaErrorMessage({code:'over_request_rate_limit'})).toContain('استنى');
  expect(mfaErrorMessage(new Error('private detail'))).not.toContain('private');
});

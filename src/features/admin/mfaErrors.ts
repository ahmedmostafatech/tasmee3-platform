export function mfaErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  if (code === 'mfa_totp_verify_not_enabled' || code === 'mfa_totp_enroll_not_enabled') {
    return 'التحقق بتطبيق المصادقة مش مفعّل في مشروع Supabase. مسؤول المنصة يحتاج يفعّل TOTP enrollment وverification.';
  }
  if (code === 'mfa_factor_not_found') return 'إعداد تطبيق المصادقة ده غير موجود. سجّل الخروج وادخل تاني لإعادة فحص عوامل الحساب.';
  if (code === 'over_request_rate_limit') return 'حاولت مرات كتير. استنى شوية قبل إدخال رمز جديد.';
  if (code === 'mfa_ip_address_mismatch') return 'عنوان الاتصال اتغيّر أثناء التحقق. أعد المحاولة من نفس الاتصال.';
  return 'التحقق لم ينجح. انتظر رمزًا جديدًا من تطبيق المصادقة، وتأكد إن وقت الهاتف مضبوط تلقائيًا، ثم حاول مرة واحدة.';
}

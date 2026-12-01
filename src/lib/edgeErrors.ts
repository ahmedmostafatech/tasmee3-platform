const messages: Record<string, string> = {
  mfa_required: 'الجلسة الحالية محتاجة تحقق بخطوتين. سجّل الخروج وادخل تاني ثم أدخل الرمز الحالي من تطبيق المصادقة.',
  MFA_REQUIRED: 'الجلسة الحالية محتاجة تحقق بخطوتين. سجّل الخروج وادخل تاني ثم أدخل الرمز الحالي من تطبيق المصادقة.',
  session_required: 'جلسة الدخول انتهت. سجّل الدخول تاني.',
  session_mismatch: 'بيانات الجلسة مش متطابقة. سجّل الخروج وادخل تاني.',
  admin_role_required: 'الحساب مش مسؤول منصة في إعدادات Auth. راجع صلاحية الحساب مع مسؤول المنصة.',
  staff_role_required: 'الحساب مش حساب موظّف معتمد. راجع صلاحية الحساب مع مسؤول المنصة.',
  profile_missing: 'سجل الحساب مش موجود في قاعدة البيانات. اطلب من مسؤول المنصة مراجعة إعداد الحساب.',
  profile_role_mismatch: 'صلاحية الحساب في Auth مش متطابقة مع سجل الحساب. مسؤول المنصة يحتاج يراجع البيانات.',
  profile_unavailable: 'تعذّر قراءة سجل الحساب من قاعدة البيانات. دي مش مشكلة رمز تحقق؛ مسؤول المنصة يحتاج يراجع الصلاحيات والترحيلات.',
  staff_inactive: 'الحساب غير نشط. تواصل مع مسؤول المنصة.',
  staff_approval_required: 'الحساب قديم ومعلّق. اطلب من مسؤول المنصة تعيين كلمة مرور له من صفحة المعلّمين.',
  class_access_denied: 'الفصل تابع لمعلّم تاني. افتح فصل من فصولك.',
  student_auth_not_configured: 'دخول الطلاب محتاج إعداد من مسؤول المنصة.',
  rate_limit_unavailable: 'إعدادات قاعدة البيانات غير مكتملة أو غير متاحة. راجع الترحيلات مع مسؤول المنصة.',
  rate_limited: 'استنى دقيقة وحاول تاني.',
  origin_not_allowed: 'عنوان الموقع مش مسموح به في إعداد APP_ORIGIN. مسؤول المنصة يحتاج يراجع الإعداد وينشر الدوال.',
};

/** Interpret stable server codes; never display arbitrary backend SQL errors. */
export async function edgeErrorMessage(error: unknown, fallback: string): Promise<string> {
  if (!error || typeof error !== 'object' || !('context' in error) || !(error.context instanceof Response)) return fallback;
  const response = error.context;
  let payload: Record<string, unknown> = {};
  try { payload = await response.clone().json(); } catch { /* Gateways may return HTML or an empty body. */ }
  const code = typeof payload?.code === 'string' ? payload.code : typeof payload?.error === 'string' ? payload.error : '';
  const message = messages[code];
  if (message) {
    const databaseCode = payload.database_code;
    return code === 'profile_unavailable' && typeof databaseCode === 'string' && /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(databaseCode)
      ? `${message} (${databaseCode})` : message;
  }
  if (response.status === 401) return 'جلسة الدخول انتهت أو بوابة الدالة رفضت التوكن. سجّل الدخول تاني، ولو استمرت المشكلة راجع إعدادات نشر الدالة.';
  if (response.status === 403) return 'الطلب اترفض بسبب الصلاحيات أو إعدادات الدالة. الرد لا يحدد إن السبب هو التحقق بخطوتين؛ راجع Response في Network.';
  if (response.status === 404) return 'خدمة العملية غير موجودة على Supabase. راجع نشر Edge Function.';
  if (response.status === 429) return messages.rate_limited;
  return fallback;
}

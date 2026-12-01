export function failure(code: string, error: string, status: number, details: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ error, code, ...details }), {
    status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export function profileLookupFailure(error: unknown): Response {
  const rawCode = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  const databaseCode = typeof rawCode === 'string' && /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(rawCode) ? rawCode : 'UNKNOWN';
  // Log only diagnostic codes, never SQL details, account identifiers or credentials.
  console.error(JSON.stringify({ event: 'staff_profile_lookup_failed', database_code: databaseCode }));
  return failure('profile_unavailable', 'تعذّر قراءة حساب الموظّف. مسؤول المنصة يحتاج يراجع سجل الحساب وصلاحيات قاعدة البيانات.', 503, {
    database_code: databaseCode,
  });
}

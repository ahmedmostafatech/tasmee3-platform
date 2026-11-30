const PRODUCTION_ORIGIN = 'https://tasmee3-platform.vercel.app';

export function applicationOrigin(): string {
  const configured = Deno.env.get('APP_ORIGIN')?.trim();
  if (!configured) return PRODUCTION_ORIGIN;
  try {
    const url = new URL(configured);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash) {
      return url.origin;
    }
  } catch { /* Invalid configuration cannot expand the allowlist. */ }
  return PRODUCTION_ORIGIN;
}

export function getCorsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': applicationOrigin(),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, PUT, DELETE',
    'Vary': 'Origin',
    'Cache-Control': 'no-store',
  };
}

// Preserve the shared export used by deployed staff function entry points.
export const corsHeaders = getCorsHeaders();

export function handleCors(req: Request) {
  const headers = getCorsHeaders();
  const origin = req.headers.get('origin');
  if (origin && origin !== applicationOrigin()) {
    return new Response(JSON.stringify({ error: 'Origin not allowed', code: 'origin_not_allowed' }), {
      status: 403, headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }
}

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export function getAdminClient() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function verifyAdmin(req: Request) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !/^Bearer [A-Za-z0-9_.-]+$/.test(authHeader) || authHeader.length > 8192) {
    throw new Response(
      JSON.stringify({ error: 'Missing Authorization header' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const token = authHeader.replace('Bearer ', '');
  const supabase = getAdminClient();
  const { data: { user }, error } = await supabase.auth.getUser(token);

  if (error || !user) {
    throw new Response(
      JSON.stringify({ error: 'Invalid or expired token' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const role = user.app_metadata?.role;
  if (role !== 'super_admin') {
    throw new Response(
      JSON.stringify({ error: 'Forbidden: Super Admin role required' }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Auth has verified this exact token before its signed AAL claim is inspected.
  let claims: { sub?: string; aal?: string };
  try {
    const encoded = token.split('.')[1];
    claims = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')));
  } catch { throw new Response(JSON.stringify({ error: 'Invalid session' }), { status: 401 }); }
  if (claims.sub !== user.id || claims.aal !== 'aal2') {
    throw new Response(JSON.stringify({ error: 'MFA_REQUIRED' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }
  const { data: profile, error: profileError } = await supabase.from('profiles')
    .select('role,status').eq('id', user.id).single();
  if (profileError || profile?.role !== 'super_admin' || profile?.status !== 'active') {
    throw new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }
  const { data: allowed, error: rateError } = await supabase.rpc('consume_admin_rate', { p_actor_id: user.id });
  if (rateError) throw new Response(JSON.stringify({ error: 'Service unavailable' }), { status: 503 });
  if (!allowed) throw new Response(JSON.stringify({ error: 'Please wait before trying again' }), { status: 429 });
  return { user, supabase };
}

export async function logAudit(
  supabase: ReturnType<typeof getAdminClient>,
  actorId: string,
  actorRole: string,
  action: string,
  targetType: string,
  targetId: string,
  meta: Record<string, unknown> = {}
) {
  const { error } = await supabase.rpc('write_server_audit', {
    p_actor_id: actorId,
    p_actor_role: actorRole,
    p_action: action,
    p_target_type: targetType,
    p_target_id: targetId,
    p_meta: meta,
  });
  if (error) throw new Error('Audit entry could not be saved');
}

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
  if (!authHeader) {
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

  return { user, supabase };
}

export async function logAudit(
  supabase: any,
  actorId: string,
  actorRole: string,
  action: string,
  targetType: string,
  targetId: string,
  meta: Record<string, any> = {}
) {
  await supabase.from('audit_log').insert({
    actor_id: actorId,
    actor_role: actorRole,
    action,
    target_type: targetType,
    target_id: targetId,
    meta,
  });
}

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { failure, profileLookupFailure } from './errors.ts';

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
    throw failure('session_required', 'Missing Authorization header', 401);
  }

  const token = authHeader.replace('Bearer ', '');
  const supabase = getAdminClient();
  const { data: { user }, error } = await supabase.auth.getUser(token);

  if (error || !user) {
    throw failure('session_required', 'Invalid or expired token', 401);
  }

  const role = user.app_metadata?.role;
  if (role !== 'super_admin') {
    throw failure('admin_role_required', 'Super Admin role required', 403);
  }

  // Auth has verified this exact token before its signed AAL claim is inspected.
  let claims: { sub?: string; aal?: string };
  try {
    const encoded = token.split('.')[1];
    claims = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')));
  } catch { throw failure('session_required', 'Invalid session', 401); }
  if (claims.sub !== user.id) throw failure('session_mismatch', 'Session identity mismatch', 403);
  if (claims.aal !== 'aal2') throw failure('mfa_required', 'MFA_REQUIRED', 403);
  const { data: profile, error: profileError } = await supabase.from('profiles')
    .select('role,status').eq('id', user.id).single();
  if (profileError) throw profileLookupFailure(profileError);
  if (!profile) throw failure('profile_missing', 'Staff profile is missing', 403);
  if (profile.role !== 'super_admin') throw failure('profile_role_mismatch', 'Staff profile role does not match Auth', 403);
  if (profile.status !== 'active') throw failure('staff_inactive', 'Staff account is inactive', 403);
  const { data: allowed, error: rateError } = await supabase.rpc('consume_admin_rate', { p_actor_id: user.id });
  if (rateError) throw failure('rate_limit_unavailable', 'Administrative database setup is unavailable', 503);
  if (!allowed) throw failure('rate_limited', 'Please wait before trying again', 429);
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

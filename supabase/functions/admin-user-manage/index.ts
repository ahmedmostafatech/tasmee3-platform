import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { corsHeaders, handleCors } from '../_shared/cors.ts';
import { verifyAdmin, logAudit } from '../_shared/auth.ts';

const manageSchema = z.object({
  action: z.enum(['suspend', 'unsuspend', 'delete', 'reset_password', 'erase_student']),
  targetUserId: z.string().uuid(),
});

serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    const { user: adminUser, supabase } = await verifyAdmin(req);

    const body = await req.json();
    const parseResult = manageSchema.safeParse(body);
    if (!parseResult.success) {
      return new Response(
        JSON.stringify({ error: 'Invalid input', details: parseResult.error.errors }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { action, targetUserId } = parseResult.data;

    if (action === 'suspend') {
      // Ban in auth & update profiles.status
      await supabase.auth.admin.updateUserById(targetUserId, {
        ban_duration: '876600h', // ~100 years
      });
      await supabase
        .from('profiles')
        .update({ status: 'suspended' })
        .eq('id', targetUserId);
    } else if (action === 'unsuspend') {
      await supabase.auth.admin.updateUserById(targetUserId, {
        ban_duration: 'none',
      });
      await supabase
        .from('profiles')
        .update({ status: 'active' })
        .eq('id', targetUserId);
    } else if (action === 'delete') {
      await supabase.auth.admin.deleteUser(targetUserId);
    } else if (action === 'reset_password') {
      const { data: userData } = await supabase.auth.admin.getUserById(targetUserId);
      if (userData?.user?.email) {
        await supabase.auth.resetPasswordForEmail(userData.user.email);
      }
    } else if (action === 'erase_student') {
      // Privacy deletion: delete student and cascade attempts/mastery
      await supabase.from('students').delete().eq('auth_user_id', targetUserId);
      await supabase.auth.admin.deleteUser(targetUserId);
    }

    // Write audit log
    await logAudit(
      supabase,
      adminUser.id,
      'super_admin',
      `user_${action}`,
      'user',
      targetUserId,
      { action }
    );

    return new Response(
      JSON.stringify({ success: true, action, targetUserId }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    if (err instanceof Response) return err;
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Internal Server Error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

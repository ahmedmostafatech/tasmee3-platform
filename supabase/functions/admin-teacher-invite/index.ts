import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { corsHeaders, handleCors } from '../_shared/cors.ts';
import { verifyAdmin, logAudit } from '../_shared/auth.ts';

const inviteSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(1).max(60),
});

serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    const { user: adminUser, supabase } = await verifyAdmin(req);

    const body = await req.json();
    const parseResult = inviteSchema.safeParse(body);
    if (!parseResult.success) {
      return new Response(
        JSON.stringify({ error: 'Invalid input', details: parseResult.error.errors }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { email, displayName } = parseResult.data;

    // Invite user via Supabase Auth Admin API
    const { data: inviteData, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(
      email,
      {
        data: { display_name: displayName },
      }
    );

    if (inviteError || !inviteData.user) {
      return new Response(
        JSON.stringify({ error: inviteError?.message || 'Failed to send invite' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Set app_metadata.role = 'teacher'
    await supabase.auth.admin.updateUserById(inviteData.user.id, {
      app_metadata: { role: 'teacher' },
    });

    // Update profile status to pending
    await supabase
      .from('profiles')
      .update({ status: 'pending', display_name: displayName, role: 'teacher' })
      .eq('id', inviteData.user.id);

    // Write audit log
    await logAudit(
      supabase,
      adminUser.id,
      'super_admin',
      'invite_teacher',
      'user',
      inviteData.user.id,
      { email, displayName }
    );

    return new Response(
      JSON.stringify({
        success: true,
        user: { id: inviteData.user.id, email, displayName, role: 'teacher', status: 'pending' },
      }),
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

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { corsHeaders, handleCors } from '../_shared/cors.ts';
import { verifyAdmin, logAudit } from '../_shared/auth.ts';

const teacherSchema = z.object({
  email: z.string().trim().email().max(254),
  displayName: z.string().trim().min(1).max(60),
  password: z.string().min(10).max(128),
}).strict();

serve(async req => {
  const cors = handleCors(req); if (cors) return cors;
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  try {
    const { user: actor, supabase } = await verifyAdmin(req);
    const parsed = teacherSchema.safeParse(await req.json());
    if (!parsed.success) return reply({ error: 'Enter a valid email, name and password of at least 10 characters.' }, 400);
    const { email, displayName, password } = parsed.data;
    await logAudit(supabase, actor.id, 'super_admin', 'create_teacher_requested', 'operation', crypto.randomUUID(), {});

    const { data, error } = await supabase.auth.admin.createUser({
      email: email.toLowerCase(), password, email_confirm: true,
      app_metadata: { role: 'teacher' }, user_metadata: { display_name: displayName },
    });
    if (error || !data.user) return reply({ error: 'Unable to create teacher. Check that the email is not already in use.' }, 400);

    const { data: profile, error: profileError } = await supabase.from('profiles')
      .update({ role: 'teacher', status: 'active', display_name: displayName })
      .eq('id', data.user.id).select('id').single();
    if (profileError || !profile) {
      await supabase.auth.admin.deleteUser(data.user.id);
      throw new Error('Teacher profile could not be created');
    }

    await logAudit(supabase, actor.id, 'super_admin', 'create_teacher', 'user', data.user.id, {});
    return reply({ success: true, user: { id: data.user.id, email: email.toLowerCase(), displayName, role: 'teacher', status: 'active' } });
  } catch (error) {
    if (error instanceof Response) return new Response(error.body, {
      status: error.status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
    return reply({ error: 'Unable to create teacher. Please try again.' }, 500);
  }
});

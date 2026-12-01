import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { getAdminClient } from '../_shared/auth.ts';
import { studentPassword } from '../_shared/student-password.ts';
import { encryptStudentPin } from '../_shared/student-pin-vault.ts';
import { getCorsHeaders, handleCors } from '../_shared/cors.ts';

const codeSchema = z.string().regex(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
const loginSchema = z.object({
  classCode: codeSchema, studentId: z.string().uuid(),
  secret: z.union([z.string().regex(/^\d{4}$/), z.string().refine(value => {
    const palette = ['🍎','⭐','🚗','🐱','🚀','🌞','⚽','🍦','🎈'];
    let remaining = value;
    for (let i = 0; i < 3; i++) {
      const symbol = palette.find(emoji => remaining.startsWith(emoji));
      if (!symbol) return false;
      remaining = remaining.slice(symbol.length);
    }
    return remaining === '';
  })]),
}).strict();
const genericError = 'استنى شوية وجرّب تاني';

Deno.serve(async req => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;
  const headers = {
    ...getCorsHeaders(), 'Content-Type': 'application/json',
  };
  const reply = (body: unknown,status = 200) => new Response(JSON.stringify(body),{status,headers});
  if (!['GET','POST'].includes(req.method)) return reply({error:genericError},405);
  try {
    const admin = getAdminClient();
    // Only use the ingress-controlled address, never a client-supplied forwarded list.
    const address = req.headers.get('x-real-ip') ?? 'unknown';
    const pepper = Deno.env.get('STUDENT_AUTH_PEPPER') ?? '';
    const ipHash = await studentPassword(address,pepper);
    const {data: allowed,error: rateError} = await admin.rpc('consume_student_auth_rate',{p_key:`student-auth:${ipHash}`});
    if (rateError) return reply({error:genericError},503);
    if (!allowed) return reply({error:genericError},429);
    if (req.method === 'GET') {
      const parsed = codeSchema.safeParse(new URL(req.url).searchParams.get('classCode'));
      if (!parsed.success) return reply({error:genericError},400);
      const {data: joinFlag,error: flagError} = await admin.from('feature_flags').select('enabled').eq('key','join_open').maybeSingle();
      if (flagError) throw flagError;
      if (joinFlag?.enabled === false) return reply({students:[]});
      const {data: classroom,error} = await admin.from('classes').select('id')
        .eq('code',parsed.data).eq('join_open',true).eq('roster_visible',true).eq('archived',false).maybeSingle();
      if (error) throw error;
      if (!classroom) return reply({students:[]});
      const {data: students,error: rosterError} = await admin.from('students')
        .select('id,display_name,avatar').eq('class_id',classroom.id).eq('archived',false)
        .order('display_name').limit(100);
      if (rosterError) throw rosterError;
      return reply({students:students.map(student => ({
        id:student.id, name:student.display_name.trim().split(/\s+/)[0], avatar:student.avatar,
      }))});
    }
    const raw = await req.text();
    if (raw.length > 1024) return reply({error:genericError},400);
    const parsed = loginSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return reply({error:genericError},400);
    const {classCode,studentId,secret} = parsed.data;
    const {data: authId,error} = await admin.rpc('verify_student_secret',{
      p_class_code:classCode,p_student_id:studentId,p_secret:secret,
    });
    if (error) throw error;
    if (!authId) return reply({error:genericError},401);
    const password = await studentPassword(studentId,pepper);
    // Migrate existing random auth passwords, but only after successful picture-secret verification.
    const {error: updateError} = await admin.auth.admin.updateUserById(authId,{password});
    if (updateError) throw updateError;
    const client = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{
      auth:{persistSession:false,autoRefreshToken:false},
    });
    const {data,error: signInError} = await client.auth.signInWithPassword({
      email:`s-${studentId}@students.invalid`,password,
    });
    if (signInError || !data.session || data.user?.app_metadata?.role !== 'student') return reply({error:genericError},401);
    const {error: auditError} = await admin.from('audit_log').insert({
      actor_id:authId,actor_role:'system',action:'student_login',target_type:'student',target_id:studentId,
    });
    if (auditError) throw auditError;
    if (/^\d{4}$/.test(secret)) {
      // Preserve the verified original PIN. A failed optional legacy backfill
      // must not reject an otherwise successful login or reset any credential.
      try {
        const ciphertext = await encryptStudentPin(studentId, secret, pepper);
        await admin.rpc('backfill_student_login_card', {
          p_student_id: studentId, p_auth_user_id: authId, p_pin: secret, p_pin_ciphertext: ciphertext,
        });
      } catch { /* The student can continue; a later successful login may retry. */ }
    }
    return reply({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
  } catch {
    return reply({error:genericError},503);
  }
});

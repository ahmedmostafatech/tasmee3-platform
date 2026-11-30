import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { corsHeaders, handleCors } from '../_shared/cors.ts';
import { verifyAdmin, logAudit } from '../_shared/auth.ts';

const inviteSchema = z.discriminatedUnion('action',[
  z.object({action:z.literal('invite'),email:z.string().email().max(254),displayName:z.string().trim().min(1).max(60)}).strict(),
  z.object({action:z.literal('resend'),targetUserId:z.string().uuid()}).strict(),
]);

serve(async req => {
  const cors = handleCors(req); if (cors) return cors;
  const reply = (body: unknown,status=200) => new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
  if (req.method!=='POST') return reply({error:'Method not allowed'},405);
  try {
    const {user:actor,supabase}=await verifyAdmin(req);
    const parsed=inviteSchema.safeParse(await req.json());
    if (!parsed.success) return reply({error:'Invalid input'},400);
    const redirectTo=`${(Deno.env.get('APP_ORIGIN') ?? 'https://tasmee3-platform.vercel.app').replace(/\/$/,'')}/accept-invite`;
    if (parsed.data.action==='resend') {
      const {targetUserId}=parsed.data;
      const {data:profile,error:profileError}=await supabase.from('profiles').select('role,status').eq('id',targetUserId).single();
      if (profileError || profile?.role!=='teacher' || profile.status==='suspended') return reply({error:'Teacher not found or unavailable'},404);
      const {data,error}=await supabase.auth.admin.getUserById(targetUserId);
      if (error || !data.user?.email) return reply({error:'Teacher unavailable'},404);
      await logAudit(supabase,actor.id,'super_admin','resend_teacher_invite_requested','user',targetUserId,{});
      const {error:resetError}=await supabase.auth.resetPasswordForEmail(data.user.email,{redirectTo});
      if (resetError) throw resetError;
      await logAudit(supabase,actor.id,'super_admin','resend_teacher_invite','user',targetUserId,{});
      return reply({success:true});
    }
    const {email,displayName}=parsed.data;
    await logAudit(supabase,actor.id,'super_admin','invite_teacher_requested','operation',crypto.randomUUID(),{});
    const {data,error}=await supabase.auth.admin.inviteUserByEmail(email,{data:{display_name:displayName},redirectTo});
    if (error || !data.user) return reply({error:'Unable to invite this email. Check whether the account already exists.'},400);
    const {error:roleError}=await supabase.auth.admin.updateUserById(data.user.id,{app_metadata:{role:'teacher'}});
    if (roleError) { await supabase.auth.admin.deleteUser(data.user.id); throw roleError; }
    const {error:profileError}=await supabase.from('profiles').update({role:'teacher',status:'pending',display_name:displayName}).eq('id',data.user.id);
    if (profileError) { await supabase.auth.admin.deleteUser(data.user.id); throw profileError; }
    await logAudit(supabase,actor.id,'super_admin','invite_teacher','user',data.user.id,{});
    return reply({success:true,user:{id:data.user.id,email,displayName,role:'teacher',status:'pending'}});
  } catch(error) {
    if (error instanceof Response) return new Response(error.body,{status:error.status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
    return reply({error:'Unable to send the invitation. Please try again.'},500);
  }
});

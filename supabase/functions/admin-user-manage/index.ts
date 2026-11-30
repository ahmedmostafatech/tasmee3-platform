import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { corsHeaders, handleCors } from '../_shared/cors.ts';
import { verifyAdmin, logAudit } from '../_shared/auth.ts';

const manageSchema = z.object({
  action: z.enum(['approve','suspend','unsuspend','delete','reset_password','erase_student']),
  targetUserId: z.string().uuid().optional(),
  targetStudentId: z.string().uuid().optional(),
  confirmation: z.string().max(60).optional(),
}).strict().refine(value => value.targetUserId || (value.action === 'erase_student' && value.targetStudentId));

serve(async req => {
  const cors = handleCors(req); if (cors) return cors;
  const reply = (body: unknown,status=200) => new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
  if (req.method !== 'POST') return reply({error:'Method not allowed'},405);
  try {
    const { user: actor,supabase } = await verifyAdmin(req);
    const parsed = manageSchema.safeParse(await req.json());
    if (!parsed.success) return reply({error:'Invalid input'},400);
    const {action,targetUserId,targetStudentId,confirmation} = parsed.data;
    let authId = targetUserId;
    let studentId: string | undefined;
    let name: string;
    let targetRole: string;
    if (action === 'erase_student') {
      let query = supabase.from('students').select('id,auth_user_id,display_name');
      query = targetStudentId ? query.eq('id',targetStudentId) : query.eq('auth_user_id',targetUserId!);
      const {data: student,error} = await query.single();
      if (error || !student || (targetUserId && student.auth_user_id !== targetUserId)) return reply({error:'Student not found'},404);
      studentId=student.id; authId=student.auth_user_id ?? undefined; name=student.display_name; targetRole='student';
    } else {
      const {data: profile,error} = await supabase.from('profiles').select('id,role,status,display_name').eq('id',authId!).single();
      if (error || !profile) return reply({error:'User not found'},404);
      name=profile.display_name; targetRole=profile.role;
    }
    if (authId===actor.id || !['teacher','student'].includes(targetRole)) return reply({error:'Forbidden target'},403);
    if (['delete','erase_student'].includes(action) && confirmation!==name) return reply({error:'Confirmation does not match'},400);
    if (action==='delete' && targetRole==='student') return reply({error:'Use erase_student for student privacy deletion'},400);
    if (action==='approve' && targetRole!=='teacher') return reply({error:'Only teachers can be approved'},400);
    if (action==='delete') {
      const {data: linked,error: linkedError}=await supabase.rpc('admin_has_linked_students',{p_teacher_id:authId!});
      if (linkedError) throw linkedError;
      if (linked) return reply({error:'Erase linked students before deleting this teacher to avoid orphaned student accounts.'},409);
    }
    await logAudit(supabase,actor.id,'super_admin',`user_${action}_requested`,action==='erase_student'?'student':'user',studentId ?? authId!,{});
    const requireSuccess = (error: unknown) => { if (error) throw new Error('Operation failed'); };
    if (action==='approve' || action==='suspend' || action==='unsuspend') {
      const {error: authError} = await supabase.auth.admin.updateUserById(authId!,{
        ...(action==='approve' ? {app_metadata:{role:'teacher'}} : {}),
        ban_duration:action==='suspend' ? '876600h' : 'none',
      });
      requireSuccess(authError);
      const {error: profileError} = await supabase.from('profiles').update({status:action==='suspend'?'suspended':'active'})
        .eq('id',authId!);
      requireSuccess(profileError);
    } else if (action==='reset_password') {
      if (targetRole!=='teacher') return reply({error:'Student passwords are reset by their teacher'},400);
      const {data,error} = await supabase.auth.admin.getUserById(authId!);
      requireSuccess(error);
      if (!data.user?.email) return reply({error:'Email unavailable'},400);
      const {error: resetError} = await supabase.auth.resetPasswordForEmail(data.user.email,{
        redirectTo:`${(Deno.env.get('APP_ORIGIN') ?? 'https://tasmee3-platform.vercel.app').replace(/\/$/,'')}/accept-invite`,
      });
      requireSuccess(resetError);
    } else {
      if (authId) { const {error} = await supabase.auth.admin.deleteUser(authId); requireSuccess(error); }
      if (action==='erase_student') {
        const {error} = await supabase.from('students').delete().eq('id',studentId!); requireSuccess(error);
      }
    }
    await logAudit(supabase,actor.id,'super_admin',`user_${action}`,action==='erase_student'?'student':'user',studentId ?? authId!,{});
    return reply({success:true,action,targetUserId:authId ?? null,targetStudentId:studentId ?? null});
  } catch (error) {
    if (error instanceof Response) return new Response(error.body,{status:error.status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
    return reply({error:'Unable to complete the operation. Please try again.'},500);
  }
});

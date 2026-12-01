import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { corsHeaders, handleCors } from '../_shared/cors.ts';
import { getAdminClient, logAudit, verifyAdmin } from '../_shared/auth.ts';
import { studentPassword } from '../_shared/student-password.ts';
import { decryptStudentPin, encryptStudentPin } from '../_shared/student-pin-vault.ts';
import { profileLookupFailure } from '../_shared/errors.ts';

const AVATAR_PALETTE = ['bear', 'cat', 'fox', 'lion', 'panda', 'rabbit', 'koala', 'owl'];

function randomPick<T>(arr: T[]): T {
  const buffer = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / arr.length) * arr.length;
  do { crypto.getRandomValues(buffer); } while (buffer[0] >= limit);
  return arr[buffer[0] % arr.length];
}

function generatePin(): string {
  const buffer = new Uint16Array(1);
  do { crypto.getRandomValues(buffer); } while (buffer[0] >= 60000);
  return String(buffer[0] % 10000).padStart(4, '0');
}

const rosterSchema = z.union([
  z.object({ classId: z.string().uuid(), names: z.array(z.string().trim().min(1).max(50)).min(1).max(100) }).strict(),
  z.object({ classId: z.string().uuid(), action: z.literal('reset_pin'), studentId: z.string().uuid() }).strict(),
  z.object({ classId: z.string().uuid(), action: z.literal('list_login_cards') }).strict(),
]);

serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;
  const reply = (error: string, code: string, status: number) => new Response(JSON.stringify({ error, code }), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
  if (req.method !== 'POST') return reply('طريقة الطلب غير مدعومة', 'method_not_allowed', 405);

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.match(/^Bearer\s+\S+$/i)) {
      return reply('جلسة الدخول انتهت. سجّل الدخول تاني', 'session_required', 401);
    }

    const token = authHeader.replace(/^Bearer\s+/i, '');
    const supabase = getAdminClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return reply('جلسة الدخول انتهت. سجّل الدخول تاني', 'session_required', 401);
    }

    if (!['teacher', 'super_admin'].includes(user.app_metadata?.role)) {
      return reply('الحساب ده مش حساب معلّم معتمد. تواصل مع مسؤول المنصة', 'staff_role_required', 403);
    }
    if (user.app_metadata.role === 'super_admin') await verifyAdmin(req);
    const { data: profile, error: profileError } = await supabase.from('profiles').select('status').eq('id', user.id).single();
    if (profileError) throw profileLookupFailure(profileError);
    if (!profile) return reply('سجل الحساب مش موجود. اطلب من مسؤول المنصة مراجعته', 'profile_missing', 403);
    if (profile?.status !== 'active') {
      return profile?.status === 'pending'
        ? reply('اطلب من مسؤول المنصة تعيين كلمة مرور لحسابك من صفحة المعلّمين، وبعدها سجّل الدخول تاني', 'staff_approval_required', 403)
        : reply('الحساب غير نشط. تواصل مع مسؤول المنصة', 'staff_inactive', 403);
    }

    const body = await req.json();
    const parseResult = rosterSchema.safeParse(body);
    if (!parseResult.success) {
      return new Response(
        JSON.stringify({ error: 'Invalid input', details: parseResult.error.errors }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }

    const { classId } = parseResult.data;

    // Verify teacher owns the class or is super_admin
    const { data: classData, error: classError } = await supabase
      .from('classes')
      .select('id, owner_id, name, code')
      .eq('id', classId)
      .single();

    if (classError || !classData) {
      return new Response(JSON.stringify({ error: 'Class not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }

    const isOwner = classData.owner_id === user.id;
    const isAdmin = user.app_metadata?.role === 'super_admin';

    if (!isOwner && !isAdmin) {
      return reply('الفصل ده تابع لمعلّم تاني. افتح فصل من فصولك', 'class_access_denied', 403);
    }

    const pepper = Deno.env.get('STUDENT_AUTH_PEPPER') ?? '';
    if (pepper.length < 32) return reply('دخول الطلاب لسه محتاج إعداد من مسؤول المنصة', 'student_auth_not_configured', 503);

    if ('action' in parseResult.data) {
      if (parseResult.data.action === 'list_login_cards') {
        // The actor, active account and exact class ownership were verified above.
        // Viewing credentials is audited before any recoverable value is returned.
        await logAudit(supabase, user.id, user.app_metadata.role, 'student_login_cards_view', 'class', classId, {});
        const { data: cards, error: cardsError } = await supabase.rpc('list_student_login_cards', { p_class_id: classId });
        if (cardsError || !Array.isArray(cards)) return reply('تعذّر تحميل بطاقات الدخول. جرّب مرة أخرى.', 'login_cards_unavailable', 503);
        const students = await Promise.all(cards.map(async (card: { id: string; name: string; avatar: string; pin_ciphertext: unknown }) => ({
          id: card.id, name: card.name, avatar: card.avatar,
          loginPin: await decryptStudentPin(card.id, card.pin_ciphertext, pepper),
        })));
        return new Response(JSON.stringify({ success: true, students, classCode: classData.code, className: classData.name }), {
          status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      }
      const { data: student, error: studentError } = await supabase.from('students')
        .select('id,display_name,avatar,auth_user_id').eq('id', parseResult.data.studentId)
        .eq('class_id', classId).eq('archived', false).single();
      if (studentError || !student?.auth_user_id) return reply('الطالب غير متاح في الفصل ده', 'student_not_found', 404);
      const loginPin = generatePin();
      const ciphertext = await encryptStudentPin(student.id, loginPin, pepper);
      await logAudit(supabase, user.id, user.app_metadata.role, 'student_pin_reset_requested', 'student', student.id, {});
      const { data: reset, error: updateError } = await supabase.rpc('reset_student_login_card', {
        p_student_id: student.id, p_class_id: classId, p_pin: loginPin, p_pin_ciphertext: ciphertext,
      });
      if (updateError) throw new Error('Unable to reset student credentials');
      if (reset !== true) return reply('الطالب غير متاح في الفصل ده', 'student_not_found', 404);
      await logAudit(supabase, user.id, user.app_metadata.role, 'student_pin_reset', 'student', student.id, {});
      return new Response(JSON.stringify({ success: true, students: [{ id: student.id, name: student.display_name,
        avatar: student.avatar, classCode: classData.code, className: classData.name, loginPin }] }), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }

    const createdStudents = [];

    for (const name of parseResult.data.names) {
      const trimmedName = name.trim();
      if (!trimmedName) continue;

      const studentUid = crypto.randomUUID();
      const loginPin = generatePin();
      const ciphertext = await encryptStudentPin(studentUid, loginPin, pepper);
      const avatar = randomPick(AVATAR_PALETTE);

      // Create student user in Supabase auth (dummy email)
      const email = `s-${studentUid}@students.invalid`;
      const tempPassword = await studentPassword(studentUid, pepper);

      const { data: authUser, error: createAuthError } = await supabase.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        app_metadata: { role: 'student' },
        user_metadata: { display_name: trimmedName },
      });

      if (createAuthError || !authUser.user) {
        throw new Error('Unable to create student');
      }

      // Commit the bcrypt verifier and recoverable encrypted copy in one DB transaction.
      const { data: studentRecord, error: studentError } = await supabase.rpc('create_student_with_login_card', {
        p_student_id: studentUid, p_class_id: classId, p_auth_user_id: authUser.user.id,
        p_display_name: trimmedName, p_avatar: avatar, p_pin: loginPin, p_pin_ciphertext: ciphertext,
      });

      if (studentError || studentRecord !== studentUid) {
        await supabase.auth.admin.deleteUser(authUser.user.id);
        throw new Error('Unable to create student');
      }

      createdStudents.push({
        id: studentUid,
        name: trimmedName,
        avatar,
        classCode: classData.code,
        className: classData.name,
        loginPin,
      });
    }

    // Write audit log
    await logAudit(
      supabase,
      user.id,
      user.app_metadata?.role || 'teacher',
      'teacher_roster_create',
      'class',
      classId,
      { count: createdStudents.length }
    );

    return new Response(
      JSON.stringify({
        success: true,
        students: createdStudents,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    if (error instanceof Response) {
      return new Response(error.body, {
        status: error.status,
        headers: { ...corsHeaders, ...Object.fromEntries(error.headers), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }
    return new Response(
      JSON.stringify({ error: 'Unable to create students. Please try again.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }
});

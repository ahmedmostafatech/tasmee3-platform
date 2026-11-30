import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { corsHeaders, handleCors } from '../_shared/cors.ts';
import { getAdminClient, logAudit } from '../_shared/auth.ts';
import { studentPassword } from '../_shared/student-password.ts';

const EMOJI_PALETTE = ['🍎', '⭐', '🚗', '🐱', '🚀', '🌞', '⚽', '🍦', '🎈'];
const AVATAR_PALETTE = ['bear', 'cat', 'fox', 'lion', 'panda', 'rabbit', 'koala', 'owl'];

function randomPick<T>(arr: T[]): T {
  const buffer = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / arr.length) * arr.length;
  do { crypto.getRandomValues(buffer); } while (buffer[0] >= limit);
  return arr[buffer[0] % arr.length];
}

function generatePicturePassword(): string[] {
  // Pick 3 emojis from the 9-emoji grid
  return [randomPick(EMOJI_PALETTE), randomPick(EMOJI_PALETTE), randomPick(EMOJI_PALETTE)];
}

const rosterSchema = z.object({
  classId: z.string().uuid(),
  names: z.array(z.string().min(1).max(50)).min(1).max(100),
});

serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const token = authHeader.replace('Bearer ', '');
    const supabase = getAdminClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!['teacher', 'super_admin'].includes(user.app_metadata?.role)) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const { data: profile } = await supabase.from('profiles').select('status').eq('id', user.id).single();
    if (profile?.status !== 'active') {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const parseResult = rosterSchema.safeParse(body);
    if (!parseResult.success) {
      return new Response(
        JSON.stringify({ error: 'Invalid input', details: parseResult.error.errors }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { classId, names } = parseResult.data;

    // Verify teacher owns the class or is super_admin
    const { data: classData, error: classError } = await supabase
      .from('classes')
      .select('id, owner_id, name, code')
      .eq('id', classId)
      .single();

    if (classError || !classData) {
      return new Response(JSON.stringify({ error: 'Class not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const isOwner = classData.owner_id === user.id;
    const isAdmin = user.app_metadata?.role === 'super_admin';

    if (!isOwner && !isAdmin) {
      return new Response(JSON.stringify({ error: 'Forbidden: You do not own this class' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const createdStudents = [];

    for (const name of names) {
      const trimmedName = name.trim();
      if (!trimmedName) continue;

      const studentUid = crypto.randomUUID();
      const picturePassword = generatePicturePassword();
      const avatar = randomPick(AVATAR_PALETTE);
      const secretString = picturePassword.join('');

      // Create student user in Supabase auth (dummy email)
      const email = `s-${studentUid}@students.invalid`;
      const tempPassword = await studentPassword(studentUid, Deno.env.get('STUDENT_AUTH_PEPPER') ?? '');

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

      // Hash secret
      const { data: hashData, error: hashError } = await supabase.rpc('hash_student_secret', {
        p_secret: secretString,
      });

      if (hashError || !hashData) {
        await supabase.auth.admin.deleteUser(authUser.user.id);
        throw new Error('Unable to secure student credentials');
      }
      const secretHash = hashData;

      // Insert student record
      const { data: studentRecord, error: studentError } = await supabase
        .from('students')
        .insert({
          id: studentUid,
          class_id: classId,
          auth_user_id: authUser.user.id,
          display_name: trimmedName,
          avatar,
          secret_hash: secretHash,
        })
        .select()
        .single();

      if (studentError) {
        await supabase.auth.admin.deleteUser(authUser.user.id);
        throw new Error('Unable to create student');
      }

      createdStudents.push({
        id: studentRecord.id,
        name: trimmedName,
        avatar,
        classCode: classData.code,
        className: classData.name,
        picturePassword, // returned ONCE for printing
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
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch {
    return new Response(
      JSON.stringify({ error: 'Unable to create students. Please try again.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

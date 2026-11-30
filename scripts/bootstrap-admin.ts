/**
 * scripts/bootstrap-admin.ts
 * Bootstraps the first super admin user using the SUPABASE_SERVICE_ROLE_KEY.
 * Usage:
 *   pnpm tsx scripts/bootstrap-admin.ts <admin-email>
 */

import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';

const email = process.argv[2];

if (!email || !email.includes('@')) {
  console.error('Usage: pnpm tsx scripts/bootstrap-admin.ts <admin-email>');
  process.exit(1);
}

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl) {
  console.error('Error: Missing VITE_SUPABASE_URL or SUPABASE_URL');
  process.exit(1);
}

if (!serviceRoleKey) {
  console.error('Error: Missing SUPABASE_SERVICE_ROLE_KEY in environment');
  console.error('Set it via: $env:SUPABASE_SERVICE_ROLE_KEY="your-key" (PowerShell) or export SUPABASE_SERVICE_ROLE_KEY=...');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function main() {
  console.log(`Checking if user ${email} exists...`);

  const { data: usersData, error: listError } = await supabase.auth.admin.listUsers();
  if (listError) {
    console.error('Failed to list users:', listError.message);
    process.exit(1);
  }

  const existingUser = usersData.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());

  let userId: string;

  if (existingUser) {
    userId = existingUser.id;
    console.log(`User exists (ID: ${userId}). Elevating role to super_admin...`);
    const { error: updateError } = await supabase.auth.admin.updateUserById(userId, {
      app_metadata: { role: 'super_admin' },
      email_confirm: true,
    });
    if (updateError) {
      console.error('Failed to update user app_metadata:', updateError.message);
      process.exit(1);
    }
  } else {
    console.log(`User does not exist. Creating new user with role super_admin...`);
    // Random temporary password
    const tempPassword = randomBytes(48).toString('base64url');
    const { data: createData, error: createError } = await supabase.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      app_metadata: { role: 'super_admin' },
      user_metadata: { display_name: 'Super Admin' },
    });

    if (createError || !createData.user) {
      console.error('Failed to create user:', createError?.message);
      process.exit(1);
    }

    userId = createData.user.id;
    console.log(`Created new admin user.`);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${(process.env.APP_ORIGIN || 'https://tasmee3-platform.vercel.app').replace(/\/$/, '')}/accept-invite`,
    });
    if (resetError) {
      console.error('The account was created, but its password setup email could not be sent. Check the Auth email settings, then request a password reset.');
      process.exit(1);
    }
    console.log('A password setup link was requested by email. No temporary password is printed.');
  }

  // Ensure profile is created & active
  const { error: profileError } = await supabase.from('profiles').upsert({
    id: userId,
    role: 'super_admin',
    display_name: 'Super Admin',
    status: 'active',
  });

  if (profileError) {
    console.error('The administrator profile could not be activated. Check the database migrations before retrying.');
    process.exit(1);
  }

  console.log(`\nSuccess! ${email} is now a super_admin.`);
  console.log('Now log in at /login and enroll TOTP MFA before opening /admin.');
}

main().catch((err) => {
  console.error('Bootstrap failed:', err);
  process.exit(1);
});

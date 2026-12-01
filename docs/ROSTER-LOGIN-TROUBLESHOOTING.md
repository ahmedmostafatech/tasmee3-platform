# Teacher and student login

## Current flow

- In **Admin → Teachers**, enter a teacher's name, email and password. The account is ready to use immediately; no activation email or separate approval is sent.
- For an existing teacher, **Password** lets the administrator set a password directly. A pending legacy account is activated; a suspended account stays suspended.
- A teacher copies the class login link, adds students and prints their four-digit login numbers. Students open that link, choose their name and enter the number. They no longer type a class code or use picture passwords.
- If a student loses the number, choose **رقم دخول جديد** beside their name. The new number replaces the old one without changing the student's progress. It is shown once, so print the card before closing it.
- Existing students with picture-password credentials need a new number once. Existing student accounts and progress stay in place.

The screenshot's account-status error came from an older invited-teacher flow. Teachers could not change their own profile status because that update is restricted. Migration `0006_direct_teacher_accounts.sql` activates older accounts when their email is confirmed. The administrator's direct password action also repairs a still-pending teacher account.

## Deploying the follow-up

These changes are local until the frontend, migration and Edge Functions are deployed. No Edge Function or secret was added. The existing `admin-teacher-invite` endpoint now creates a confirmed active account directly.

1. Start Docker Desktop, then apply and test locally:
   ```powershell
   corepack.cmd pnpm dlx supabase start
   corepack.cmd pnpm dlx supabase migration up --local
   corepack.cmd pnpm dlx supabase test db
   ```
   Make sure migrations `0004`, `0005` and `0006` are applied in order. Do not reset a remote database.
2. Once local database tests pass, confirm the CLI is linked to staging, then run:
   ```powershell
   corepack.cmd pnpm dlx supabase db push
   corepack.cmd pnpm dlx supabase functions deploy admin-teacher-invite
   corepack.cmd pnpm dlx supabase functions deploy admin-user-manage
   corepack.cmd pnpm dlx supabase functions deploy teacher-roster-create
   corepack.cmd pnpm dlx supabase functions deploy student-auth --no-verify-jwt
   ```
   Redeploy `student-auth` if its Phase 3 deployment is still pending; that function already accepts four-digit PINs. Keep JWT verification enabled for staff functions.
3. Deploy the frontend. Keep `APP_ORIGIN` set to the exact frontend origin and preserve the existing `STUDENT_AUTH_PEPPER`; no new secrets are required.
4. In staging, verify that a newly created teacher can sign in, a pending legacy teacher can sign in after an admin sets their password, and a suspended teacher remains blocked. Add a student, print the login card, sign in from the class link, save an attempt, then reset a student's number and confirm their saved progress remains.

## If the old CORS error still appears

The student login endpoint allows only the configured `APP_ORIGIN` (or the production application origin if unset). Never set it to `*` or `null`. Check the browser request's origin and the endpoint's preflight response. After changing a Supabase function, redeploy it; after changing frontend environment values, rebuild and deploy the frontend.

The roster function returns a stable `code` with staff errors: `session_required` means sign in again; `staff_role_required` means the server-side Auth role is wrong; `staff_approval_required` means use the admin password action for an old pending account; `staff_inactive` means the account is suspended or unavailable; `class_access_denied` means the teacher opened another teacher's class; `profile_unavailable` means the database lookup failed; and `student_auth_not_configured` means the existing pepper is missing. Do not share access tokens, student PINs or secret values in screenshots or logs.

## Local verification

`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` and the Playwright browser suite cover the local changes. Database and real Edge behavior still need the local pgTAP and staging checks above; no remote change has been made from this workspace.

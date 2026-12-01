# Teacher and student login

## Current flow

- In **Admin → Teachers**, enter a teacher's name, email and password. The account is ready to use immediately; no activation email or separate approval is sent.
- For an existing teacher, **Password** lets the administrator set a password directly. A pending legacy account is activated; a suspended account stays suspended.
- A teacher copies the class login link, adds students and prints their four-digit login numbers. Students open that link, choose their name and enter the number. They no longer type a class code or use picture passwords.
- A teacher can reopen **Class → أكواد الدخول** to view and copy saved student numbers, print one card or print every available card. The class code is also visible in the class header. Viewing, copying and printing do not change login numbers.
- If a student loses the number, check **أكواد الدخول** first. **رقم دخول جديد** explicitly replaces the old number without changing saved progress; the new number remains available for later printing.
- Numbers created before migration `0009_recoverable_student_login_cards.sql` have only a bcrypt verifier. They stay unchanged and appear as unavailable until the student's next successful numeric login saves an encrypted copy, or the teacher explicitly resets the number. Picture-password credentials still require an explicit new numeric number.
- Existing students with picture-password credentials need a new number once. Existing student accounts and progress stay in place.

The account-status screenshot indicates a failed database lookup, not proof of a pending invitation. A pending legacy account is a separate condition. Migration `0006_direct_teacher_accounts.sql` activates older accounts when their email is confirmed; the administrator's direct password action also repairs a still-pending teacher account. Neither fixes a missing profile or missing database grants by itself.

## Diagnosis of the 422 / 403 / 404 screenshots

- `422` at an Auth factor `/verify` endpoint means the verification request was rejected. The exact Auth response code is needed to distinguish a rejected TOTP value, expired challenge, missing factor or disabled verification. Wait for a new code and enable automatic date/time on the phone; do not share QR codes or setup keys. Local TOTP enrollment/verification are now enabled in `supabase/config.jsonc`; this does not change the remote project's Auth settings.
- `403` from `admin-teacher-invite` was always displayed as an MFA problem by the old frontend. That was incorrect: the backend could also reject a role/profile or origin. The updated backend returns a specific `code`, and the frontend interprets it without exposing internal database errors. Do not disable MFA or RLS to suppress the failure.
- The roster error is returned while reading the caller's `profiles` record, before creating students or hashing their PINs. The new response includes `profile_unavailable` with an allowlisted `database_code`. `42501` indicates a privilege problem; `PGRST116` can indicate a missing or invisible profile. Both need database inspection, not new student PINs.
- A `teachers` request returning `404` must be inspected in Network to determine whether it is the document navigation or an API call. The SPA fallback in `vercel.json` now targets `/` with `cleanUrls` enabled; the old fallback targeted `/index.html`. This change needs a Vercel deployment and direct-route refresh testing.

### Read-only checks to run in Supabase

Open the intended Supabase project, go to SQL Editor, create a new query and paste `supabase/diagnostics/auth-readiness.sql`. It contains only SELECT queries and returns no emails, IDs, passwords or tokens. Run each SELECT separately if the editor shows only the last result grid. Share the three result grids, or the error code if a SELECT fails.

Expected: the RPC/profile presence flags are true; `service_can_select` for `profiles`, `classes`, `students` and `feature_flags` is true; required write privileges on `profiles`, `students` and `audit_log` are true; missing staff profiles and mismatched role counts are zero. Active administrator counts are platform totals, not proof that the currently signed-in account is configured correctly.

Migration `0007_edge_service_permissions.sql` grants the Edge service the specific schema/table/sequence access it needs. Earlier migrations depended on the project's default table grants, which can vary. This is a defensible configuration fix, not proof that remote grants caused the screenshot. It does not grant clients new access, change RLS or create missing profiles.

### Browser checks

After deployment, sign out and sign in again. Complete MFA once with a fresh authenticator code. Open DevTools → Network, clear old entries, and try adding one teacher once. If it fails, select `admin-teacher-invite`, open Response, and share only HTTP status, `code`, and `database_code` if present. Repeat once for `teacher-roster-create`. Do not share request headers, payloads, access tokens, teacher passwords or student PINs. A bare old `Forbidden` response without the new code can indicate an older deployed function, so check the function's deployment before drawing conclusions.

Paste `/admin/teachers` directly into the address bar and refresh. The document request should return 200 and the SPA should render or redirect to login. A 404 needs the request URL and its Network Type; do not treat every 404 as an authentication error.

## Deploying the follow-up

For the recoverable-code follow-up, see `docs/STUDENT-LOGIN-CARDS.md`. Apply migration `0009` before deploying `teacher-roster-create`, `student-auth` and the frontend. Preserve the existing `STUDENT_AUTH_PEPPER`; do not rotate it to enable display or printing.

These changes are local until the frontend, migration and Edge Functions are deployed. No Edge Function or secret was added. The existing `admin-teacher-invite` endpoint now creates a confirmed active account directly.

1. Start Docker Desktop, then apply and test locally:
   ```powershell
   corepack.cmd pnpm dlx supabase start
   corepack.cmd pnpm dlx supabase migration up --local
   corepack.cmd pnpm dlx supabase test db
   ```
   Make sure migrations `0004` through `0007` are applied in order. Do not reset a remote database.
2. Once local database tests pass, confirm the CLI is linked to staging, then run:
   ```powershell
   corepack.cmd pnpm dlx supabase db push
   corepack.cmd pnpm dlx supabase functions deploy admin-teacher-invite
   corepack.cmd pnpm dlx supabase functions deploy admin-user-manage
   corepack.cmd pnpm dlx supabase functions deploy teacher-roster-create
   corepack.cmd pnpm dlx supabase functions deploy student-auth --no-verify-jwt
   ```
   Redeploy all four functions: their shared authentication module now imports the new diagnostic helper. Keep JWT verification enabled for staff functions.
3. Deploy the frontend. Keep `APP_ORIGIN` set to the exact frontend origin and preserve the existing `STUDENT_AUTH_PEPPER`; no new secrets are required.
   Check remote Auth TOTP enrollment/verification settings separately; changing the local configuration does not update the remote dashboard.
4. In staging, verify that a newly created teacher can sign in, a pending legacy teacher can sign in after an admin sets their password, and a suspended teacher remains blocked. Add a student, print the login card, sign in from the class link, save an attempt, then reset a student's number and confirm their saved progress remains.

## If the old CORS error still appears

The student login endpoint allows only the configured `APP_ORIGIN` (or the production application origin if unset). Never set it to `*` or `null`. Check the browser request's origin and the endpoint's preflight response. After changing a Supabase function, redeploy it; after changing frontend environment values, rebuild and deploy the frontend.

The roster function returns a stable `code` with staff errors: `session_required` means sign in again; `staff_role_required` means the server-side Auth role is wrong; `staff_approval_required` means use the admin password action for an old pending account; `staff_inactive` means the account is suspended or unavailable; `class_access_denied` means the teacher opened another teacher's class; `profile_unavailable` means the database lookup failed; and `student_auth_not_configured` means the existing pepper is missing. Do not share access tokens, student PINs or secret values in screenshots or logs.

## Local verification

`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` and the Playwright browser suite cover the local changes. Database and real Edge behavior still need the local pgTAP and staging checks above; no remote change has been made from this workspace.

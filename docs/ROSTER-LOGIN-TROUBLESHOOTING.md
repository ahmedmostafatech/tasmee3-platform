# Student login CORS and teacher roster recovery

## What the screenshots establish

The student request is rejected at CORS preflight because `student-auth` returns `Access-Control-Allow-Origin: null`. The previous implementation did exactly that when the Edge secret `APP_ORIGIN` was absent. It now falls back only to the deployment origin shown in the browser: `https://tasmee3-platform.vercel.app`. An explicitly configured, valid origin overrides that fallback. Other origins, including a literal `null` origin, remain denied; no wildcard is used.

The roster request returns HTTP 403 with the body `Forbidden`. In the previous handler that body could mean either an unsupported `app_metadata.role` or a non-active profile. A screenshot alone cannot distinguish those two cases. Inspection found a concrete activation bug: `AcceptInvitePage` attempted to update `profiles.status` directly as the invited teacher and ignored the RLS error. Teachers do not have permission to approve their own profiles, so a valid invited teacher could remain `pending` and correctly be denied roster creation. Account approval must happen through the audited administrator action; do not remove the active-profile or role check.

The revised roster handler reports actionable Arabic messages with these stable codes:

| HTTP | Code | Resolution |
|---|---|---|
| 401 | `session_required` | Sign out and sign in again. |
| 403 | `staff_role_required` | An administrator must verify the Auth user's server-managed role. Changing user metadata or local storage cannot authorize the user. |
| 403 | `staff_approval_required` | Approve the pending teacher through the administrator interface, then sign in again. |
| 403 | `staff_inactive` | Ask the administrator to review the suspended/missing account. |
| 403 | `class_access_denied` | Open a class owned by the signed-in teacher, or use a verified administrator session. |
| 503 | `profile_unavailable` | Check that migrations are applied and retry; this is a backend lookup failure, not evidence that the user lacks a role. |
| 503 | `student_auth_not_configured` | Configure `STUDENT_AUTH_PEPPER` in Edge secrets. |

The favicon 404 in the screenshot is separate from these failures and does not explain either login or roster rejection.

## Deployment and configuration steps

These changes are local source changes until the functions are redeployed. Use your own terminal for interactive authentication and secret entry; do not paste tokens, keys or the pepper into chat.

1. From the repository root, authenticate only if the CLI requests it:

   ```powershell
   corepack.cmd pnpm dlx supabase login
   ```

2. Confirm that the CLI is linked to the intended project. The production project visible in the supplied screenshots is `ilnnsuscfbgfavkifrql`. Test migrations locally first and follow the phase report before pushing any pending migrations to staging/production. Never reset the remote database.

3. Explicitly set the public canonical origin:

   ```powershell
   corepack.cmd pnpm dlx supabase secrets set APP_ORIGIN=https://tasmee3-platform.vercel.app
   ```

   For a custom domain, use that exact origin instead. For local Edge testing, use the exact Vite browser origin, normally `http://localhost:3000`; do not use `*` or `null`.

4. Make sure the existing `STUDENT_AUTH_PEPPER` is configured in the project's Edge secret store. Preserve its current value. If it has never existed, generate it locally without printing it and upload the ignored file:

   ```powershell
   node -e "const fs=require('node:fs');const p='.env.student.local';const s=fs.existsSync(p)?fs.readFileSync(p,'utf8'):'';if(!/^STUDENT_AUTH_PEPPER=/m.test(s))fs.appendFileSync(p,'\nSTUDENT_AUTH_PEPPER='+require('node:crypto').randomBytes(48).toString('base64')+'\n');"
   corepack.cmd pnpm dlx supabase secrets set --env-file .env.student.local
   ```

   Do not replace an existing remote pepper with a newly generated one merely to retry a deployment. Both roster creation and student authentication must use the same server-side secret.

5. Deploy the repaired handlers after local tests and the required migrations are green:

   ```powershell
   corepack.cmd pnpm dlx supabase functions deploy student-auth --no-verify-jwt
   corepack.cmd pnpm dlx supabase functions deploy teacher-roster-create
   ```

   `student-auth` intentionally supports public preflight and validates login itself. Staff functions continue verifying the user's signed session and role. Do not disable JWT verification on the roster function to suppress a 403.

6. Verify the public preflight without any credentials:

   ```powershell
   curl.exe -i -X OPTIONS "https://ilnnsuscfbgfavkifrql.supabase.co/functions/v1/student-auth" -H "Origin: https://tasmee3-platform.vercel.app" -H "Access-Control-Request-Method: GET" -H "Access-Control-Request-Headers: apikey,content-type"
   ```

   Expected: HTTP 204, `Access-Control-Allow-Origin: https://tasmee3-platform.vercel.app`, `Vary: Origin`, and no token/roster body. An unknown origin should return 403 and must not receive an allow header matching that unknown origin.

7. Sign into the administrator interface, complete MFA, and approve the pending teacher. If the teacher was manually created rather than invited, verify their **Auth app metadata** contains `role: teacher`, and their matching `profiles` row has `role: teacher` and `status: active`. Use the audited administrator actions; do not grant teachers permission to update their own role/status.

8. Sign the teacher out and in again, open one of their own classes, and add one test student. Print the picture password immediately, then verify student login and a saved attempt against the real backend. If a failure remains, inspect the response `code` in Network; never share access tokens or picture passwords in logs/screenshots.

## Local regression evidence

Focused Vitest tests cover the production fallback origin, configured origins with trailing slashes, rejection of unknown/null origins, public preflight, pending/suspended staff, profile backend failure, class ownership, successful teacher roster creation, missing pepper and hashing failure without plaintext fallback. Auth/DB boundaries are mocked in these HTTP-handler tests; deployment and live database behavior still require the steps above.

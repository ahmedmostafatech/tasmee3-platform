# Phase 4 report - Teacher results and administration
Date: 2026-12-01 | Branch: `main` | Phase 4: `34e1b81`; simplified login: `aedad3c`; diagnostic fixes below are uncommitted

## Summary (max 5 lines)
Implemented class-level teacher results with date/student filters, practice analytics, student drill-down, CSV export and print layout.
Added an administrator portal for overview, teachers, classes, students, content, words, audit, settings and system health.
Administrative reads and mutations are guarded by an active super-admin account and verified MFA (AAL2); mutations are rate-limited and audited.
Added migrations `0005_phase4_results_admin.sql` and `0006_direct_teacher_accounts.sql`, with pgTAP coverage.
Simplified teacher accounts to direct email/password setup and student login to a shared class link, name and four-digit PIN.
Local type, lint, build, unit and browser checks pass; local pgTAP and real Supabase staging verification remain pending.

## Done vs plan
| Task | Status (done / partial / not done) | Notes |
|---|---|---|
| Teacher results | done | Class date range and student selection, attempt totals, accuracy, activity trend, student/word heatmap, weak-word and letter-error summaries, detail view, CSV and print/PDF layout. Responses are paginated and signal when detail is truncated. |
| Administrator portal | done | Overview, teacher/class/student management, templates and global word review, audit log, feature settings and database health sections. |
| Administrative authorization | done | Database and Edge checks require the authenticated super-admin role, an active profile and an AAL2 session. Direct reads/writes are constrained by updated RLS policies. |
| Audited administrative actions | done | Sensitive mutations use the protected RPC/Edge paths, require typed confirmation for destructive actions, apply a per-admin rate limit and write server-side audit entries. |
| Supabase verification | partial | Migration and pgTAP suites are present. Local pgTAP and live Supabase/Edge deployment checks have not been run. |

## Commands run and results (no secrets)
- `corepack.cmd pnpm typecheck`: passed.
- `corepack.cmd pnpm lint`: passed with zero warnings.
- `corepack.cmd pnpm test`: passed, 104 tests across 15 files, including direct teacher creation/password reset, diagnostic error mapping, MFA recovery messaging and student PIN boundaries.
- `corepack.cmd pnpm build`: passed. The main JavaScript entry is about 610 kB uncompressed / 176 kB gzip. Vite reports its existing non-fatal warning for chunks above 500 kB uncompressed.
- `corepack.cmd pnpm test:e2e --workers=1`: passed, 37 Chromium tests. The successful run used a local Vite server and `PLAYWRIGHT_EXTERNAL_SERVER=1`. Added rejected-TOTP recovery and non-MFA error regression coverage. Test data and Supabase responses are fixtures; no production records were accessed.
- `docker info`: Docker client is installed, but the Docker Engine pipe is inaccessible. `supabase` and `deno` are not installed on PATH, so local migration/pgTAP tests were not run.
- No remote migration, Edge deployment, secret update or production-data operation was attempted.

## Follow-up: simpler authentication (2026-12-01)
- Admin teacher creation now accepts name, email and a password, creates a confirmed active teacher, and sends no activation email. Manual approval and invitation-resend actions are removed from the admin page. Admins can set passwords directly; pending legacy teachers are activated, while suspended accounts stay suspended.
- Students now open a teacher-shared class link, choose their name and avatar label, then enter a four-digit PIN. Teachers can replace a student's old picture password with a new PIN without changing the student's ID or saved progress.
- `teacher-roster-create` returns login cards with `Cache-Control: no-store`. Added reset-PIN authorization and hashing tests, direct teacher Auth tests, student login journey tests, and screenshots at `auth-simple-teacher-account.png`, `auth-simple-student-cards.png` and `auth-simple-student-login.png`.
- Added migration `0006_direct_teacher_accounts.sql` to activate older teachers when their email is confirmed, with `supabase/tests/0006_direct_teacher_accounts_test.sql` for the account behavior. The pgTAP file is present but has not been executed.

## Database and Edge changes
- Added `0007_edge_service_permissions.sql` and a pgTAP suite for explicit service schema/table/audit-sequence privileges. Existing default grants were previously assumed. Remote privilege state is unknown; this migration does not change client grants or RLS policies, and does not repair missing profiles.
- Added `supabase/diagnostics/auth-readiness.sql` with read-only aggregate schema, service-grant and staff-profile checks. Updated Edge helpers return specific safe error codes; the frontend no longer identifies every 403 as an MFA failure. Full SQL messages and credentials are not returned or logged.
- Enabled TOTP in local Supabase configuration and added explicit post-verification AAL checking. Remote MFA settings still require verification. Adjusted the Vercel SPA fallback for clean URLs; deployed direct-navigation behavior remains unverified because public HTTP probes from this workspace could not connect.
- Added `supabase/migrations/0005_phase4_results_admin.sql`. It adds MFA/active-account authorization, class-results and administrator read/mutation RPCs, audit/rate-limit helpers, tighter staff/storage RLS, initial administrator settings and family-template provisioning, plus archived-attempt retention cleanup.
- Added `supabase/tests/0005_phase4_results_admin_test.sql`. It covers administrator AAL/role enforcement, teacher result ownership and aggregation, administrative read/mutation behavior, audit and permissions. It is not yet recorded as executed.
- Added `supabase/migrations/0006_direct_teacher_accounts.sql` and `supabase/tests/0006_direct_teacher_accounts_test.sql` for legacy teacher account activation. Neither SQL test suite has been run in this workspace.
- No new Edge Function was added. Existing handlers changed and must be redeployed together with their shared auth/CORS code: `admin-teacher-invite`, `admin-user-manage`, `teacher-roster-create` and `student-auth`.
- No new Supabase secret was introduced. The handlers continue to use platform-provided `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; student auth and roster creation continue to require the existing `STUDENT_AUTH_PEPPER`. `APP_ORIGIN` is also consumed for the canonical CORS allowlist. Keep it set to the exact deployed application origin and do not rotate the pepper.

## Security and evidence
- [x] Admin RPCs and Edge endpoints reject non-admin, inactive or non-AAL2 sessions; HTTP tests cover unauthorized student/teacher access and MFA gating.
- [x] Sensitive updates are routed through audited server-side operations, protected by bounded input, confirmation for destructive actions and rate limiting.
- [x] Updated CORS handling denies unlisted origins and uses `no-store` on sensitive responses.
- [x] CSV export protects spreadsheet-formula-like student names; the browser test checks a value beginning with `=`.
- [ ] Run the SQL/pgTAP suite locally and verify the migration and Edge functions against Supabase staging.
- Screenshots are in `docs/reports/img/`: administrator sections and MFA gate, plus teacher results desktop, mobile and student detail.
- Authentication follow-up screenshots are in `docs/reports/img/auth-simple-*.png`.
- Browser tests use mocked Auth/PostgREST responses and exercise the actual React routes. They are not proof of database policy behavior or a deployed Edge integration.

## Human actions needed before Supabase deployment
1. Start Docker Desktop, then run local migrations and database tests from the repository root:
   ```powershell
   corepack.cmd pnpm dlx supabase start
   corepack.cmd pnpm dlx supabase migration up --local
   corepack.cmd pnpm dlx supabase test db
   ```
   Confirm migrations `0004` through `0007` are applied in order. Do not reset a remote database.
2. After local SQL tests pass and the linked project is confirmed as staging, push pending migrations and deploy the updated handlers:
   ```powershell
   corepack.cmd pnpm dlx supabase db push
   corepack.cmd pnpm dlx supabase functions deploy admin-teacher-invite
   corepack.cmd pnpm dlx supabase functions deploy admin-user-manage
   corepack.cmd pnpm dlx supabase functions deploy teacher-roster-create
   corepack.cmd pnpm dlx supabase functions deploy student-auth --no-verify-jwt
   ```
   Keep gateway JWT verification enabled for staff functions. `student-auth` is intentionally public at the gateway and validates requests itself.
3. Deploy the updated frontend. Verify `APP_ORIGIN` matches the exact frontend origin and preserve the existing `STUDENT_AUTH_PEPPER` value. No new secret needs uploading.
4. In staging, verify administrator MFA gates, direct teacher account/password setup, teacher class ownership/results, CORS allow/deny behavior, class-link student login, PIN reset and saved-progress continuity with test accounts.

## Ready for next phase? (yes / blocked by ...)
Phase 4 and simplified authentication are committed. The diagnostic follow-up and explicit service grants are uncommitted on `main`. Backend acceptance remains blocked by local pgTAP execution and real Supabase staging migration/Edge verification. Screenshots establish failing requests but not the remote database error code; run the read-only diagnostic before claiming a definitive production root cause.

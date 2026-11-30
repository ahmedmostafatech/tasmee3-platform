# Phase 4 report - Teacher results and administration
Date: 2026-12-01 | Branch: `phase/4-results-admin` | Base commit: `65161cc` (Phase 3); Phase 4 changes are uncommitted

## Summary (max 5 lines)
Implemented class-level teacher results with date/student filters, practice analytics, student drill-down, CSV export and print layout.
Added an administrator portal for overview, teachers, classes, students, content, words, audit, settings and system health.
Administrative reads and mutations are guarded by an active super-admin account and verified MFA (AAL2); mutations are rate-limited and audited.
Added migration `0005_phase4_results_admin.sql` and pgTAP coverage; the new local UI and HTTP tests pass.
Database migration tests and real Supabase staging verification remain pending because the local Docker engine is unavailable.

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
- `corepack.cmd pnpm test`: passed, 90 tests across 13 files. This includes new results analytics/API tests and administrator, authorization and Edge handler tests.
- `corepack.cmd pnpm build`: passed. The main JavaScript entry is 609.88 kB uncompressed / 175.69 kB gzip. Vite reports its existing non-fatal warning for chunks above 500 kB uncompressed.
- `corepack.cmd pnpm test:e2e --workers=1`: passed, 30 Chromium tests. The configured port was already serving the project, so the successful run used `PLAYWRIGHT_EXTERNAL_SERVER=1` against that Vite server. Test data and Supabase responses are fixtures; no production records were accessed.
- `docker info`: Docker client is installed, but the Docker Engine pipe is inaccessible. `supabase` and `deno` are not installed on PATH, so local migration/pgTAP tests were not run.
- No remote migration, Edge deployment, secret update or production-data operation was attempted.

## Database and Edge changes
- Added `supabase/migrations/0005_phase4_results_admin.sql`. It adds MFA/active-account authorization, class-results and administrator read/mutation RPCs, audit/rate-limit helpers, tighter staff/storage RLS, initial administrator settings and family-template provisioning, plus archived-attempt retention cleanup.
- Added `supabase/tests/0005_phase4_results_admin_test.sql`. It covers administrator AAL/role enforcement, teacher result ownership and aggregation, administrative read/mutation behavior, audit and permissions. It is not yet recorded as executed.
- No new Edge Function was added. Existing handlers changed and must be redeployed together with their shared auth/CORS code: `admin-teacher-invite`, `admin-user-manage`, `teacher-roster-create` and `student-auth`.
- No new Supabase secret was introduced. The handlers continue to use platform-provided `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; student auth and roster creation continue to require the existing `STUDENT_AUTH_PEPPER`. `APP_ORIGIN` is also consumed for the canonical CORS allowlist and invite redirects. Keep its existing value set to the exact deployed application origin; do not rotate the pepper.

## Security and evidence
- [x] Admin RPCs and Edge endpoints reject non-admin, inactive or non-AAL2 sessions; HTTP tests cover unauthorized student/teacher access and MFA gating.
- [x] Sensitive updates are routed through audited server-side operations, protected by bounded input, confirmation for destructive actions and rate limiting.
- [x] Updated CORS handling denies unlisted origins and uses `no-store` on sensitive responses.
- [x] CSV export protects spreadsheet-formula-like student names; the browser test checks a value beginning with `=`.
- [ ] Run the SQL/pgTAP suite locally and verify the migration and Edge functions against Supabase staging.
- Screenshots are in `docs/reports/img/`: administrator sections and MFA gate, plus teacher results desktop, mobile and student detail.
- Browser tests use mocked Auth/PostgREST responses and exercise the actual React routes. They are not proof of database policy behavior or a deployed Edge integration.

## Human actions needed before Supabase deployment
1. Start Docker Desktop, then run local migrations and database tests from the repository root:
   ```powershell
   corepack.cmd pnpm dlx supabase start
   corepack.cmd pnpm dlx supabase migration up --local
   corepack.cmd pnpm dlx supabase test db
   ```
   Confirm Phase 3 migration `0004_student_play.sql` is included/applied before `0005_phase4_results_admin.sql`. Do not reset a remote database.
2. After local SQL tests pass and the linked project is confirmed as staging, push pending migrations and deploy the updated handlers:
   ```powershell
   corepack.cmd pnpm dlx supabase db push
   corepack.cmd pnpm dlx supabase functions deploy admin-teacher-invite
   corepack.cmd pnpm dlx supabase functions deploy admin-user-manage
   corepack.cmd pnpm dlx supabase functions deploy teacher-roster-create
   corepack.cmd pnpm dlx supabase functions deploy student-auth --no-verify-jwt
   ```
   Keep gateway JWT verification enabled for staff functions. `student-auth` is intentionally public at the gateway and validates requests itself.
3. Verify `APP_ORIGIN` matches the exact frontend origin and preserve the existing `STUDENT_AUTH_PEPPER` value. Phase 4 adds no new secret to upload.
4. In staging, verify administrator MFA gates, audited changes, teacher class ownership/results, CORS allow/deny behavior, roster login and migration behavior with test accounts.

## Ready for next phase? (yes / blocked by ...)
Implementation and frontend acceptance checks are complete. Backend acceptance is blocked by local pgTAP execution and real Supabase staging migration/Edge verification. All Phase 4 code and the report remain uncommitted on `phase/4-results-admin`.

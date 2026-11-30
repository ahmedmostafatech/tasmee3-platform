# PHASE 1 - Database, RLS, auth, roles, admin bootstrap
Goal: the secure data layer and staff authentication. Teachers can only exist by admin invite.
Tasks
1. Migrations for all tables in docs/SPEC.md section 6 (checks, FKs, indexes, updated_at triggers, pgcrypto). RLS enabled in the same migration. `revoke all` from anon on every table/function except what is intentionally public.
2. Helper functions (auth_role, is_admin, owns_class, student_id) per docs/SECURITY.md; trigger on `auth.users` insert that creates `profiles` using ONLY `raw_app_meta_data.role`.
3. Policies exactly as the RLS matrix; admin policies require aal2. RPCs: `submit_attempt`, `ping`, admin KPI views/RPCs (read-only, admin-only). Trigger maintaining `mastery`.
4. pgTAP tests for every row of the matrix and the escalation attempts listed in SECURITY.md. All must pass locally and in CI.
5. Edge Functions shared layer `_shared/` (CORS, Zod parse, role verify, rate limit, audit helper) + `admin-teacher-invite` + `admin-user-manage` with tests.
6. `scripts/bootstrap-admin.ts` (see runbook).
7. Frontend: auth provider, `/login` (staff), role-based redirect, protected routes, forced MFA enrollment/verification for admins, suspended-account screen, sign-out everywhere, session expiry handling. Teacher invite acceptance page (set password).
8. Apply auth settings via Management API or output the human checklist: email confirmation on, MFA TOTP on, site URL + redirect allow-list = production URL, password min length 10, disable open signups.
Acceptance
- [ ] `supabase test db` green with the full matrix.  - [ ] With only the anon key, `curl` on every table returns nothing/401 (evidence in report).  - [ ] Admin logs in with MFA; invites a teacher; teacher accepts and reaches /teacher.  - [ ] A user cannot change own role (test).  - [ ] Audit log rows for invite/suspend.  - [ ] Report with RLS test output.

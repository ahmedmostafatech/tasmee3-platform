# SECURITY

## Assets and threats
Assets: children's names/progress, teacher content, admin power. Threats: a curious student, a random internet user, a malicious teacher, a stolen teacher/admin password, bots creating accounts, XSS through teacher-entered words, leaked keys.

## RLS matrix (deny by default; anon has NO access to any table)
| table | student | teacher | super_admin |
|---|---|---|---|
| profiles | read self | read self | read all (writes via functions) |
| classes | - | CRUD own | read all |
| students | read self | read own classes (writes via functions) | read all |
| lessons / words | read those in active assignments of own class | CRUD own; read published templates | read/write all |
| assignments | read own class, active | CRUD for own classes | read all |
| attempts | insert via submit_attempt only; read own | read for own classes | read all |
| mastery | read own | read own classes | read all |
| audit_log | - | - | read |
| feature_flags | read | read | write |
Helpers (SECURITY DEFINER, `set search_path = ''`, schema-qualified names): auth_role(), is_admin(), owns_class(uuid), student_id(). Role comes from `auth.jwt()->'app_metadata'->>'role'`.

## Controls
- Auth: staff password min 10 chars; admin TOTP MFA enforced (aal2) for all /admin data via RLS (`(auth.jwt()->>'aal') = 'aal2'`); email confirmation on; teacher signup closed (invite only); sessions refresh via supabase-js defaults; student idle sign-out 30 min.
- Student login: lockout (5 fails/10 min per student), per-IP rate limit, generic error messages, secrets stored hashed (crypt/bf), never logged.
- Edge Functions: verify JWT role server-side with `auth.getUser(jwt)`; validate input with Zod; CORS only the production origin; service role only from `Deno.env`; every privileged action writes audit_log; no stack traces to clients.
- Storage: bucket `word-media` (images jpeg/png/webp <= 1 MB, audio webm/mp3 <= 500 KB). Path `{owner_id}/{uuid}.ext`; write only into own folder; no SVG (XSS). Validate MIME and size on client and via policy.
- XSS: React escaping only; no dangerouslySetInnerHTML; teacher text rendered as text; CSV export prefixes cells starting with = + - @ with an apostrophe (formula injection).
- Headers (vercel.json): Content-Security-Policy `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://REF.supabase.co; media-src 'self' blob: https://REF.supabase.co; font-src 'self'; connect-src 'self' https://REF.supabase.co wss://REF.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`, Strict-Transport-Security (1 year), X-Content-Type-Options nosniff, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy `microphone=(self), camera=(), geolocation=()`.
- Secrets: only in secret stores; CI secret scan (gitleaks); rotation steps documented; service role never in client bundles (CI greps the build output for `service_role` and `eyJ` JWTs other than the anon key).
- Privacy (children): minimum data (first name/nickname, avatar; no photos, no email, no phone), no trackers, retention job, admin tool to export/erase one student, audit of admin access. Check school/parent consent requirements and local law (Egypt Law 151/2020); this pack is not legal advice.
- Backups & recovery: weekly `pg_dump` via GitHub Actions to private encrypted storage; documented restore drill. Note: Supabase free projects pause after inactivity - use a scheduled health ping or a paid plan for production.
- Monitoring: Sentry with PII scrubbing (no names/typed text), uptime monitor on /health, admin Health page.

## Required automated tests
pgTAP (supabase/tests): anon cannot select/insert any table; teacher A cannot see teacher B's classes/lessons/students/attempts; student cannot read other students' attempts/mastery; student cannot insert attempts for unassigned words or other students; student cannot write mastery; user cannot change own role/app_metadata; non-admin cannot read audit_log; admin without aal2 is denied. Playwright: the same boundaries through the UI/API. Edge function tests: lockout, rate limit, role checks.

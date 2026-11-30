# SPEC - Tasmee3 v1

## 1. Product
Teachers assign spelling/dictation practice. A student hears a word (and sees an emoji/picture/meaning) and types it on an on-screen letter board with instant, friendly correction, in Arabic or English. Teachers see results. The owner (super admin) sees and manages everything.
Goals: simple for a 6-year-old, simple for a teacher, safe by default, cheap to run.
Non-goals v1: payments, parent accounts, chat/messaging between users, live classes.

## 2. Roles
- super_admin (1-3 people): everything; MFA required.
- teacher: invited by an admin only; manages own classes/lessons.
- student: created by a teacher; no email; logs in with class code + avatar/name + picture password.
Role lives in `auth.users.raw_app_meta_data.role` (set only by service role) and is mirrored in `profiles.role`. Authorization never reads `user_metadata`.

## 3. Core flows
1. Admin invites teacher by email -> teacher sets password -> lands on /teacher.
2. Teacher creates class (gets a 6-char code) -> adds students (paste names) -> prints login cards (name, avatar, picture password, class code).
3. Teacher creates/edits lessons (words with hint, emoji, optional image/audio) or copies an admin template -> assigns a lesson to a class (mode, optional due date).
4. Student logs in -> sees assigned lessons as big cards -> plays -> stars/streak -> results stored.
5. Teacher reads results (per class / student / word) and exports CSV. Admin sees platform-wide KPIs, audit log, settings.

## 4. Architecture
Browser SPA (React) on Vercel -> Supabase (Auth, PostgREST with RLS, Storage, Realtime unused v1) -> Edge Functions (Deno) for privileged flows with the service role.
Environments: local (`supabase start`), production; staging project recommended (second free project). CI: GitHub Actions (typecheck, lint, test, build, pgTAP, Playwright vs preview, secret scan). Deploy: Vercel Git integration; DB migrations via `supabase db push` from a protected workflow.

## 5. Repo layout (single package)
```
src/{app,routes,features/{auth,student,teacher,admin,lessons,play,results},components/ui,lib,i18n,styles}
supabase/{migrations,functions/{_shared,student-auth,teacher-roster-create,admin-teacher-invite,admin-user-manage},tests,seed.sql,config.toml}
scripts/bootstrap-admin.ts   docs/   .github/workflows/ci.yml   vercel.json   .env.example
```

## 6. Data model (Postgres, schema public)
- profiles(id pk fk auth.users, role check in (super_admin,teacher,student), display_name, status check in (active,pending,suspended), created_at, last_seen_at)
- classes(id, owner_id fk profiles, name, code unique default random 6 chars (no 0/O/1/I), join_open bool, archived bool, created_at)
- students(id, class_id fk, auth_user_id unique fk auth.users, display_name, avatar text, secret_hash text, failed_attempts int, locked_until timestamptz, archived bool, created_at)
- lessons(id, owner_id fk profiles, title, description, is_template bool, template_published bool, created_at)
- words(id, lesson_id fk, text, lang check in (ar,en), hint, emoji, image_path, audio_path, pos)
- assignments(id, class_id fk, lesson_id fk, mode check in (guided,exam,pick_word,pick_picture), input_style check in (tiles,keyboard), active bool, due_at, created_by, created_at)
- attempts(id bigint identity, student_id, word_id, assignment_id, mode, typed, correct, mistakes, hints, ms, created_at)
- mastery(student_id, word_id, box 0-4, next_due, streak, updated_at, pk(student_id,word_id)) - maintained ONLY by a trigger on attempts (Leitner: first-try correct without hint -> box+1 else box=0; intervals 0,1,3,7,14 days)
- audit_log(id, actor_id, actor_role, action, target_type, target_id, meta jsonb, at) - insert only through SECURITY DEFINER functions; admin read-only
- feature_flags(key pk, enabled, meta jsonb)  rate_limits(key, window_start, count)
Constraints: length checks on all text fields, FK ON DELETE CASCADE where data belongs to the parent, indexes on every FK and on (class_id, created_at), attempts(student_id, created_at).

## 7. Edge Functions (all validate input with Zod, CORS limited to the production origin, rate limited, write audit_log)
- student-auth (public, verify_jwt=false): input {classCode, studentId, secret}. Checks class join_open, locks after 5 failures for 10 min, verifies secret with pgcrypto crypt. Signs the student in server-side (auth user email `s-<studentId>@students.invalid`, password = HMAC-SHA256(STUDENT_AUTH_PEPPER, studentId); the kid never knows it) and returns {access_token, refresh_token}. Also `GET ?classCode=` returns only first names + avatars of non-archived students for the picker (rate limited per IP; teacher can disable via class setting `roster_visible`).
- teacher-roster-create (teacher JWT): bulk-creates students + auth users, generates secrets (3-emoji picture password from a 9-emoji grid, or 4-digit PIN), stores only hashes, returns the secrets ONCE for printing. Also reset-secret.
- admin-teacher-invite (admin JWT): inviteUserByEmail with app_metadata.role=teacher, creates profile(status pending until accepted).
- admin-user-manage (admin JWT): suspend/unsuspend (auth ban + profiles.status), delete user (cascade), send password-reset link, erase student data (privacy request). All audited.

## 8. Frontend routes
`/` (two big buttons: I'm a student / I'm a teacher) | `/student/login` | `/student` | `/student/play/:assignmentId` | `/login` (staff, redirects by role) | `/teacher` | `/teacher/classes/:id` (tabs: students, assignments, results) | `/teacher/lessons`, `/teacher/lessons/:id`, `/teacher/templates` | `/teacher/settings` | `/admin` | `/admin/teachers` | `/admin/classes` | `/admin/students` | `/admin/content` | `/admin/audit` | `/admin/settings` | `/admin/health` | `/health` (public connectivity self-check).
Route guards are UX only; RLS is the real protection.

## 9. Play engine
- Prompt: emoji/image + hint + audio (teacher recording if present, else browser TTS en-US/ar). Auto-play slowly once; buttons: listen, slow, hint.
- Input: `tiles` (word letters + 3 distractors, tap in order; wrong tile shakes, not placed) for early grades; `keyboard` (full AR or EN on-screen keyboard; physical keyboard also works).
- Modes: guided (wrong letter rejected, mistakes counted) | exam (checked at the end, 2 tries, then answer shown) | pick_word | pick_picture.
- Arabic normalization when comparing: strip tashkeel/tatweel; treat (أ إ آ ا), (ة ه), (ى ي) as equal unless the class sets `strict_arabic`.
- Hint reveals the next correct letter and is recorded. Stars: 3 = no mistakes, 2 = >60% first-try, 1 = completed.
- Attempts submitted via RPC `submit_attempt` (validates the student has an active assignment containing the word). Offline-tolerant queue (IndexedDB) retries on reconnect.
- Never use harsh red/failure sounds or timers on student screens.

## 10. i18n / RTL / a11y / performance
Arabic default RTL, English via dictionary; numerals Western digits in UI. WCAG AA contrast, visible focus, keyboard operable, `prefers-reduced-motion` respected, all instructions available as audio for pre-readers. Initial JS <= 250 KB gzip, route-level code splitting, LCP < 2.5 s on a mid Android phone. All pages `noindex`.

## 11. Decisions & defaults (edit before Phase 0 if you disagree)
D1 SPA (no SSR) | D2 student login = roster + picture password (not anonymous, so progress survives cleared browsers and other devices) | D3 teachers invite-only | D4 privileged ops only in Edge Functions | D5 self-hosted fonts, zero trackers | D6 Arabic default | D7 local + production (+ staging recommended) | D8 admin MFA (TOTP) required | D9 CSV export only (no xlsx dependency) | D10 retention: attempts of archived classes deleted after 12 months (pg_cron).

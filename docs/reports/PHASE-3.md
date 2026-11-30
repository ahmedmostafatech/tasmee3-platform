# Phase 3 report - Student app and play engine
Date: 2026-11-30 | Branch/PR: `phase/3-student-play` (local branch; no PR published) | Commit: working tree, not committed

## Summary (max 5 lines)
Implemented student picture-password login, assigned-lesson home, due-word review, and a lazy-loaded play engine.
Added guided/exam/word-choice/picture-choice modes, Arabic normalization, audio, hints, stars, streaks and optional local-only speech recognition.
Added durable user-scoped IndexedDB delivery with retry and server-side idempotency/correctness checks.
Repaired roster credential provisioning and restricted student access to credential hashes and staff operations.
Local frontend/HTTP tests pass; database and real-device acceptance require the checks listed below.

## Done vs plan
| Task | Status (done / partial / not done) | Notes |
|---|---|---|
| Student auth and login | partial | HTTP handler and tests implemented. Service-only SQL verification serializes failures, locks at 5 failures for 10 minutes, and IP-HMAC buckets permit 30 requests/minute. Actual pgTAP/live Edge execution remains pending. |
| Student home | done | Avatar, calendar-day streak, lesson cards, latest per-word stars, due-word review and loading/error/empty states. |
| Play engine | done | Arabic/English letter tiles and keyboard, physical typing, guided rejection, exam with two tries, choice modes, hints, teacher recording before TTS and slow audio. |
| Offline attempts | done | IndexedDB transaction must commit before completing a word. Retry on reconnect and every 15 seconds. Stable delivery UUID; server deduplicates by student + UUID. Failed assignments do not block other queued work. |
| Rewards | done | First-try/unhinted star calculation, short Egyptian Arabic encouragement, local chime, motion-aware confetti and persistent mute. |
| Safety and responsive UX | partial | Student-only guards, no external student links, 64px minimum button targets, 30-minute idle sign-out and microphone cleanup. Real Android/iPad testing pending. |
| Performance | partial | Student/staff/play/confetti chunks split. Initial JS measured below 250 KB gzip. Lighthouse mobile LCP measurement pending. |

## Commands run and results (no secrets)
- `corepack.cmd pnpm typecheck`: passed.
- `corepack.cmd pnpm lint`: passed with zero warnings.
- `corepack.cmd pnpm test`: 34 tests passed across 8 files, including real Edge handler entry points with injected Auth/DB boundaries and four deterministic idle-expiry tests.
- `corepack.cmd pnpm build`: passed after the final source changes; initial entry JS 175.20 kB gzip (175,196 bytes measured independently with Node gzip); play route 4.05 kB gzip, student route 6.62 kB gzip, confetti 4.28 kB gzip. Vite's non-fatal >500 kB uncompressed-chunk warning remains; the specified initial gzip budget passes.
- Playwright: seven journey/mode/offline/role scenarios passed in an iterative suite run. The initial browser-clock idle test was replaced with persisted wall-time expiry; the final targeted idle run passed (1 test, 16.2s), and the final responsive run passed (3 tests, 17.9s). All 11 individual scenarios have passed across these runs; this is not presented as one final uninterrupted 11-test run.
- Browser test harness corrections: use the actual accessible student name (decorative avatar is hidden from assistive technology), wait for the lazy play route before disconnecting, and test a sleeping tab with a persisted expired activity timestamp. These preserve the intended assertions.
- On this Windows sandbox, managed Vite teardown could hang. Successful final targeted runs used a separately started test-only Vite server with `PLAYWRIGHT_EXTERNAL_SERVER=1`; that server was stopped at handoff. CI retains Playwright-managed server startup on Linux.
- Local database testing: Docker daemon is not running (`docker info` cannot connect to `docker_engine`); Supabase and Deno executables are not installed on PATH. No remote migration, deployment or production-data operation was attempted.
- `supabase/tests/0004_student_play_test.sql`: added behavioral pgTAP coverage; not represented as executed.
- `git diff --check`: passed during implementation.
- Production JavaScript scan: no `service_role` marker found; no secret values were printed.

## Security checklist for this phase
- [x] No new tables; existing RLS preserved and relevant staff/storage policies strengthened.
- [x] Credential SQL functions restricted to `service_role`; authenticated clients cannot select password hashes.
- [x] Client roles read from `app_metadata` only; profile failures no longer manufacture an active user.
- [x] Student tokens rejected by teacher roster and both admin endpoints in HTTP-boundary tests.
- [x] Request validation, fixed-origin student-auth CORS, generic errors and `no-store` token/roster responses.
- [x] Privileged login/denial audit entries contain IDs only, never picture passwords or typed answers.
- [x] No plaintext-secret fallback; existing fallback rows are migrated to bcrypt and existing random auth passwords are migrated only after valid picture-secret verification.
- [x] Client `correct` flags are ignored by SQL; assignment membership, mode and account status are checked again on submission.
- [x] Duplicate delivery cannot create a second attempt or advance mastery twice.
- [ ] Execute the new pgTAP suite against a local Supabase stack and verify live gateway IP-header behavior.

## Evidence
- Screenshots saved by `e2e/student.spec.ts` and inspected: `phase-3-results-desktop.png`, `phase-3-play-393x851.png`, `phase-3-play-851x393.png`, `phase-3-play-820x1180.png` under `docs/reports/img/`.
- Responsive checks verified no horizontal page overflow and at least 64px height for every enabled button at all three viewport sizes.
- These are automated desktop Chromium captures, not photographs or captures from physical Android/iPad devices.
- Routes: `/student/login`, `/student`, `/student/play/:assignmentId`, `/student/play/:assignmentId?review=1`.
- Browser tests intercept the test-only Supabase hostname; no production students or credentials are used. The browser tests exercise actual React, routing, session handling and IndexedDB, while Auth/PostgREST responses are fixtures.
- CI now includes student browser tests, screenshot artifacts and a local Supabase/pgTAP job; CI has not been run from this workspace.

## Deviations and decisions (what changed vs the spec and why)
- Repository instructions and source specifications live under `tasmee3-agent-pack/`, rather than the repository root. The required AGENTS/SPEC/SECURITY/DESIGN/CLI-RUNBOOK/phase documents were read there.
- Speech input is offered only when Web Speech supports local processing. Browsers without that support keep the full typing experience; children's microphone recordings are not sent to a remote recognition service.
- Choice assignments with fewer than two distinct usable choices fall back to spelling input, retaining the assigned mode for submission. Picture choices require actual emoji/image content.
- Cached lessons support an already loaded/offline student session. An offline fresh-page application-shell load is not implemented; no service worker was requested.
- Durable storage failure stops word completion with a retry action, instead of claiming that unsaved work has been saved.
- Removed the legacy eight-argument `submit_attempt` RPC; the new nine-argument version requires a client delivery UUID. The student app and migration must be deployed together.
- The existing Phase 1 pgTAP suite now checks RLS through `pg_class.relrowsecurity` and checks the updated RPC signature.

## Known issues / tech debt
- Local pgTAP and actual deployed Edge/Supabase integration are not yet verified. Do not promote this phase on frontend mocks alone.
- Physical Android and iPad screenshots, real on-device voice/TTS behavior and Lighthouse mobile LCP < 2.5 seconds remain unverified.
- The gateway must overwrite `x-real-ip`; verify this in staging. Missing IP headers share a conservative rate-limit bucket. Never configure a proxy that forwards a caller-controlled `x-real-ip` unchanged.
- A queued attempt for a revoked/inactive assignment remains pending for the same student rather than being silently discarded; later valid attempts still sync.
- Pending attempts remain user-scoped in IndexedDB after sign-out so that the same student can sync them on next sign-in. Cached dashboard data is cleared on explicit/idle sign-out.
- No PR or deployment was created. The branch remains available locally for review and database/device acceptance.

## Human actions needed (exact copy-paste steps)
1. Start Docker Desktop and wait until the Linux engine is ready. Then, from the repository root:
   ```powershell
   corepack.cmd pnpm dlx supabase start
   corepack.cmd pnpm dlx supabase migration up --local
   corepack.cmd pnpm dlx supabase test db
   ```
   These commands must succeed locally before applying migrations to a remote project. Do not use a production database reset.
2. Prepare a dedicated ignored Edge env file. Generate the pepper once; preserve an existing value. The following command prints no secret:
   ```powershell
   node -e "const fs=require('node:fs'); const p='.env.student.local'; const s=fs.existsSync(p)?fs.readFileSync(p,'utf8'):''; if(!/^STUDENT_AUTH_PEPPER=/m.test(s)) fs.appendFileSync(p,'\nSTUDENT_AUTH_PEPPER='+require('node:crypto').randomBytes(48).toString('base64')+'\n');"
   $studentOrigin = Read-Host 'Enter the exact application origin, such as https://your-school.vercel.app'
   Add-Content -LiteralPath .env.student.local -Value "APP_ORIGIN=$studentOrigin"
   ```
   For local Edge testing, set `APP_ORIGIN=http://localhost:3000` to match the local browser origin instead. Keep a single canonical origin entry in the file. Never paste the pepper into chat or commit the env file.
3. After local SQL tests pass, authenticate the Supabase CLI in your own terminal if required. Confirm the linked project is staging before running:
   ```powershell
   corepack.cmd pnpm dlx supabase db push
   corepack.cmd pnpm dlx supabase secrets set --env-file .env.student.local
   corepack.cmd pnpm dlx supabase functions deploy student-auth --no-verify-jwt
   corepack.cmd pnpm dlx supabase functions deploy teacher-roster-create
   ```
   `student-auth` is intentionally public at the gateway; its own validation, rate limit and secret verification enforce login. Staff functions retain gateway JWT verification.
4. In staging, create a test roster through the teacher UI, print its one-time picture passwords, and verify login/play/saved results, five-failure lockout, disabled roster/join settings, suspension, offline reconnect and gateway IP isolation against the real backend.
5. Run the frontend checks and capture real-device evidence:
   ```powershell
   corepack.cmd pnpm typecheck
   corepack.cmd pnpm lint
   corepack.cmd pnpm test
   corepack.cmd pnpm build
   corepack.cmd pnpm test:e2e --workers=1
   ```
   Test portrait/landscape on a mid-range Android phone and an iPad, add screenshots under `docs/reports/img/`, and run Lighthouse mobile against the production build. Record measured LCP and device/browser versions here.

## Ready for next phase? (yes / blocked by ...)
Blocked by local pgTAP, real Supabase/Edge staging verification, physical-device evidence and Lighthouse acceptance. The implementation is available on `phase/3-student-play`; this report does not mark Phase 3 fully accepted.

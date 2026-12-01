# Teacher controls, media, audio and live progress

Date: December 1, 2026

## Delivered

- Optional lesson description and word hint/emoji; optional HTTPS image/audio references and file uploads.
- Teacher microphone recordings with preview, removal, track cleanup and a 60-second cap. Storage allows supported image/audio uploads up to 5 MB, including MP4 audio.
- Per-lesson full/word/custom letter boards, audio/slow/autoplay switches, hint/meaning/microphone switches, hint limits, and exam attempt limits.
- Transactional lesson editing. Removed words are archived; changed spellings/languages are versioned so historical attempts keep their original word text and identity.
- A class **متابعة مباشرة** tab showing the roster, current word, completion, mistakes, and separate aid counts, with stale/disconnected states. Visible panels poll every three seconds; student heartbeats run every 15 seconds.
- Browser audio voice readiness, language selection, queue resumption, explicit failure messages, recording fallback and cancellation. Recording watchdogs cover startup/buffering rather than truncating healthy playback.

## Verification

- `pnpm typecheck`: passed.
- `pnpm lint`: passed.
- `pnpm test`: 145 tests passed across 25 files.
- `pnpm build`: passed. Vite still reports the existing large main-chunk advisory.
- Full Chromium Playwright suite against a separately managed Vite test server: **48 passed in 56.1 seconds**. This includes existing admin/roster/results/offline tests and new media, recording, controls and live-monitor tests.
- All migration files applied successfully to an isolated PostgreSQL 17 container. All **201 pgTAP assertions** passed, including 31 new checks for settings validation, atomic save rollback, foreign/duplicate word IDs, media URL validation, archival/versioning, student isolation and suspended staff.
- The isolated SQL environment provided small Auth/Storage compatibility schemas; this was not a full local Supabase stack or a hosted Supabase acceptance run.
- `git diff --check`: passed.

Visual evidence, inspected at desktop and phone widths:

- `img/teacher-controls-desktop.png`
- `img/teacher-controls-mobile.png`
- `img/teacher-live-monitor-mobile.png`

Older report screenshots overwritten by routine E2E runs were restored; only the new evidence is retained with this change.

## Deployment and remaining acceptance

Apply `supabase/migrations/0008_teacher_practice_controls.sql` before deploying the frontend. If prior migrations were run manually in SQL Editor, reconcile migration history rather than replaying initial migrations blindly. No new Edge Function or secret is needed. See `docs/TEACHER-PRACTICE-CONTROLS.md` for the teacher workflow and deployment checks.

No hosted database migration, commit, push or deployment was performed. Real device audio, microphone permission behavior and hosted Supabase Storage/Auth integration remain acceptance checks. Browser-generated pronunciation still depends on an installed matching voice; teacher recordings are available when a device voice is absent. Browser tests stub media and do not prove audible output from physical speakers.

Monitoring reports are best-effort client telemetry, do not contain typed answers and do not replace server-computed attempt correctness. Offline work remains queued by the existing student storage flow. Teacher support changes are loaded when the student dashboard refreshes or reloads.

The temporary SQL container was named `tasmee3-controls-db`. Cleanup initially failed after Docker Desktop became unavailable; if it remains after Docker restarts, remove only that temporary container and its test volume. The separately managed Vite test server was stopped after testing.

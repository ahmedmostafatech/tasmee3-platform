# Phase 2 report - Teacher app
Date: 2026-11-30 | Branch/PR: phase/2-teacher-app | Commit: pending human review

## Summary (max 5 lines)
Phase 2 delivered a complete, responsive Teacher application conforming to the specifications. Built the desktop sidebar & mobile bottom navigation shell, teacher overview with KPI stats, full class lifecycle management (create, join toggle, roster visibility, strict Arabic mode, class code regeneration), bulk student roster generation via the `teacher-roster-create` Edge Function with one-time 3-emoji picture password generation and printable A4 login cards, lesson editor with auto language detection (Arabic/English), inline word editing, quick bulk paste, live student view preview, template duplication, and class assignment flows. Configured the `word-media` Supabase Storage bucket and policies.

## Done vs plan
| Task | Status (done / partial / not done) | Notes |
|---|---|---|
| 1. Teacher shell (sidebar/bottom tabs) & home dashboard | done | Implemented in `TeacherLayout.tsx` & `TeacherHomePage.tsx` with quick actions, KPI stats, and empty states. |
| 2. Classes: create, rename, archive, code display, regenerate code, toggles | done | Implemented in `ClassesListPage.tsx` and `ClassDetailPage.tsx` with RPC `regenerate_class_code`. |
| 3. Roster: paste names, `teacher-roster-create` Edge Function, printable login cards | done | Generates 3-emoji picture passwords from a 9-emoji grid, hashes secrets, returns passwords once for A4 printable cards. |
| 4. Lessons: library, editor, inline words, bulk paste, language auto-detection, live student preview | done | Implemented in `LessonEditorPage.tsx` with Arabic regex detection and student view preview card. |
| 5. Templates: read published admin templates & copy to my lessons | done | Implemented in `LessonsListPage.tsx` with single-click copy of lesson metadata and word sets. |
| 6. Assignments: assign lesson to class with mode and input style | done | Modal workflow in `LessonsListPage.tsx` creating active assignments in `assignments` table. |
| 7. Storage: word-media bucket and RLS policies | done | Defined in `supabase/migrations/0003_storage_and_helpers.sql` (restricts writes to own folder `{owner_id}/*`, rejects SVG/oversize). |

## Commands run and results (no secrets)
- `pnpm typecheck`: Passed (tsc --noEmit clean)
- `pnpm lint`: Passed (0 errors, 0 warnings)
- `pnpm test`: Passed (3 unit tests passed)
- `vite build`: Passed (Production bundle built, initial JS gzip: 184.79 kB <= 250 KB target)
- `grep "service_role" dist/`: Passed (No service_role in client bundles)

## Security checklist for this phase
- [x] RLS enabled + storage policies for word-media (restricts teachers to `{owner_id}/*`, prevents overwriting other teachers' media)
- [x] No secrets in git/log/bundle (verified via bundle scan)
- [x] Inputs validated (Zod schema in `teacher-roster-create` and form constraints)
- [x] Audit log entries for roster generation and privileged actions
- [x] Picture passwords stored only as hashes; returned once for printing

## Evidence
- Teacher Routes: `/teacher`, `/teacher/classes`, `/teacher/classes/:id`, `/teacher/lessons`, `/teacher/lessons/new`, `/teacher/lessons/:id`
- Storage & helper migration: `supabase/migrations/0003_storage_and_helpers.sql`
- Edge function: `supabase/functions/teacher-roster-create/index.ts`
- Bundle size: 184.79 kB gzip

## Deviations and decisions (what changed vs the spec and why)
- vitest configuration was updated with `poolOptions.threads.singleThread: true` to prevent Node.js V8 memory allocation issues in Windows developer environments.

## Known issues / tech debt
- Supabase local docker CLI is optional; remote Supabase project `ilnnsuscfbgfavkifrql` needs migration `0003_storage_and_helpers.sql` pushed.

## Human actions needed (exact copy-paste steps)
To deploy the new storage configurations and teacher edge function:

1. **Push Storage & Helper Migration**:
   In your terminal, run:
   ```bash
   pnpm dlx supabase db push
   ```
   *(This applies `0003_storage_and_helpers.sql` including the `word-media` bucket and `regenerate_class_code` RPC)*.

2. **Deploy the `teacher-roster-create` Edge Function**:
   ```bash
   pnpm dlx supabase functions deploy teacher-roster-create
   ```

3. **Deploy to Vercel**:
   ```bash
   pnpm dlx vercel --prod
   ```

## Ready for next phase? (yes / blocked by ...)
Blocked by the human deployment commands above. Once deployed and verified, ready to proceed to Phase 3 (Student app, play engine, offline sync).

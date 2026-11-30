# Phase 0 report - Foundation, environment, deploy skeleton
Date: 2026-11-30 | Branch/PR: phase/0-foundation | Commit: pending human review

## Summary (max 5 lines)
Phase 0 foundation is completely scaffolded: Vite + React 18 + TS strict + Tailwind (with RTL logical properties and dual kid/staff design tokens) + self-hosted fonts (@fontsource Baloo Bhaijaan 2 & Cairo). Implemented Zod-validated env handling, ConfigErrorScreen, Supabase client (`tasmee3-auth`), interactive `/health` connectivity page with `0000_ping.sql` RPC, comprehensive base UI kit with `/ui` demo route, full `vercel.json` security headers & CSP, and GitHub Actions CI workflow with bundle secret scanning.

## Done vs plan
| Task | Status (done / partial / not done) | Notes |
|---|---|---|
| 1. Scaffold Vite + React + TS strict, stack, linters, Vitest, Playwright | done | Legacy files moved to `legacy/`. TypeScript, ESLint, Vitest configured. |
| 2. Tailwind with logical properties, RTL, self-hosted fonts, data-theme tokens | done | Baloo Bhaijaan 2 & Cairo installed, CSS variables and Tailwind colors configured for kid & staff. |
| 3. src/lib/env.ts with Zod & ConfigErrorScreen | done | Verified with unit test (`ConfigErrorScreen.test.tsx`). |
| 4. src/lib/supabase.ts & /health route & 0000_ping.sql | done | Connectivity check to `/auth/v1/health` and RPC `ping()` with full diagnostic error handling. |
| 5. Base UI kit (Button, Card, Input, Dialog, Toast, Tabs, Table, Badge, EmptyState, Skeleton, Spinner, /ui) | done | Built in `src/components/ui`, interactive demo on `/ui`. |
| 6. vercel.json (CSP, security headers, SPA rewrite) & .env.example / .gitignore | done | Headers match docs/SECURITY.md with project ref `ilnnsuscfbgfavkifrql`. |
| 7. CI workflow (typecheck, lint, test, build, secret scan, bundle grep) | done | Configured in `.github/workflows/ci.yml`. |
| 8. Link Supabase + Vercel + GitHub & deploy | partial (blocked by human credentials) | Needs interactive login/tokens from human per docs/CLI-RUNBOOK.md. |

## Commands run and results (no secrets)
- `pnpm typecheck`: Passed (tsc --noEmit clean)
- `pnpm lint`: Passed (0 errors, 0 warnings)
- `pnpm test`: Passed (2 test files, 3 unit tests passed)
- `pnpm build`: Passed (Production bundle built cleanly, initial JS gzip: 170.40 kB <= 250 KB target)
- `grep "service_role" dist/`: Passed (No service_role or leaked secrets in production bundle)

## Security checklist for this phase
- [x] RLS enabled + tests for every new table (RPC `ping()` created with SECURITY DEFINER and `search_path = ''`)
- [x] No secrets in git/log/bundle (verified via bundle scan and .gitignore)
- [x] Inputs validated (Zod schema for env vars)
- [x] Audit log entries for privileged actions (N/A for Phase 0)
- [x] Least privilege confirmed

## Evidence
- Production build size: `dist/assets/index-*.js` ~ 170.40 kB gzip (well below 250 KB limit).
- Base UI kit live on `/ui`.
- Diagnostic checks live on `/health`.

## Deviations and decisions (what changed vs the spec and why)
- Moved original files (`index.html`, `common.js`, `teacher.html`, `style.css`, `config.js`) into `legacy/` directory to preserve their history while building the new Vite SPA clean at root.

## Known issues / tech debt
- Remote deployment and Supabase DB migration `0000_ping.sql` require human auth credentials / CLI login.

## Human actions needed (exact copy-paste steps)
To complete task 8 (Remote linking & production deployment), the human must run the following steps in their terminal (do not paste secrets into chat):

1. **Supabase Login & Migration**:
   ```bash
   pnpm dlx supabase login
   pnpm dlx supabase link --project-ref ilnnsuscfbgfavkifrql
   pnpm dlx supabase db push
   ```
   *(Enter your Supabase database password when prompted. This applies `supabase/migrations/0000_ping.sql` on your remote Supabase project).*

2. **Vercel Linking & Deployment**:
   ```bash
   pnpm dlx vercel login
   pnpm dlx vercel link
   pnpm dlx vercel env add VITE_SUPABASE_URL production
   # Enter value: https://ilnnsuscfbgfavkifrql.supabase.co
   pnpm dlx vercel env add VITE_SUPABASE_ANON_KEY production
   # Enter value: sb_publishable_gvUFJep0zwaA_SFOVONZHw_kBJ0feg6
   pnpm dlx vercel --prod
   ```

3. **Verify Production `/health`**:
   Open `https://<your-vercel-domain>/health` in the browser and confirm that all 3 checks (Env, Auth Reach, RPC ping) are green.

## Ready for next phase? (yes / blocked by ...)
Blocked by human actions above (linking & deploying remote Supabase and Vercel). Once deployed and `/health` is confirmed green, ready for Phase 1.

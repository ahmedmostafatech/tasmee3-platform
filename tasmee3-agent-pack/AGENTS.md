# AGENTS.md - rules for the coding agent

Project: Tasmee3 (تسميع) - dictation/spelling practice platform (Arabic + English) with student, teacher and super-admin apps.
Read in this order: this file -> docs/SPEC.md -> docs/SECURITY.md -> docs/DESIGN.md -> docs/CLI-RUNBOOK.md -> the ONE phase file you were given.

## Stack (do not change without asking)
Vite + React 18 + TypeScript (strict) + React Router + TanStack Query + Tailwind CSS + Radix/shadcn-style components + React Hook Form + Zod + Supabase (Auth, Postgres+RLS, Storage, Edge Functions) + Vercel. Package manager: pnpm. Tests: Vitest, Testing Library, Playwright, pgTAP (`supabase test db`).

## Language
UI text: Arabic first (RTL), English secondary via a small i18n dictionary. Code, comments, commits, docs: English. Use CSS logical properties (ms-/me-/ps-/pe-, start/end) - never left/right.

## Hard rules
1. Never commit secrets. Never print secret values (tokens, service_role, DB password, pepper) in logs, reports or chat. Secrets live in `.env.secrets.local` (gitignored) or Supabase/GitHub/Vercel secret stores.
2. The `service_role` key is used ONLY inside Edge Functions (Supabase secrets) and `scripts/bootstrap-admin.ts` run locally. Never in `src/`, never as a `VITE_*` variable.
3. Authorization uses `app_metadata.role` and RLS. Never trust `user_metadata`, URL params, localStorage or any client-sent role.
4. Every table has RLS enabled in the same migration that creates it. Deny by default. Add/extend pgTAP tests for every policy.
5. No `dangerouslySetInnerHTML`, no `eval`, no third-party trackers/analytics/fonts CDNs (children's product). Fonts are self-hosted via @fontsource.
6. Anything needing an interactive login, a secret value, or a dashboard-only toggle: STOP and write the exact human steps. Do not guess or fake it.
7. Destructive commands (`supabase db reset`, dropping data, force push) are forbidden on production. Run migrations locally first, then staging/prod via `supabase db push`.
8. No placeholders or TODOs in delivered code. If something is out of scope, list it in the report under "Known issues".
9. Small, conventional commits (`feat:`, `fix:`, `chore:`). One phase = one branch `phase/N-name` + PR; do not merge to main without the human's OK unless the phase file says so.

## Definition of done (every phase)
`pnpm typecheck && pnpm lint && pnpm test && pnpm build` pass; `supabase test db` passes (when DB touched); Playwright smoke passes (when UI touched); the phase acceptance checklist is fully ticked; `docs/reports/PHASE-N.md` written from docs/REPORT-TEMPLATE.md with evidence (command summaries, screenshots in docs/reports/img/).

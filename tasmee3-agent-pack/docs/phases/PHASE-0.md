# PHASE 0 - Foundation, environment, deploy skeleton
Goal: a React app deployed on Vercel that proves it can reach Supabase, with the design system skeleton and CI. No business features.
Tasks
1. Scaffold Vite + React + TS strict at repo root (keep the old static files out of the new tree; move them to `legacy/` or delete after confirming). Add the stack from AGENTS.md, ESLint, Prettier, Vitest, Playwright.
2. Tailwind with logical properties, `<html lang="ar" dir="rtl">`, self-hosted fonts (@fontsource Baloo Bhaijaan 2 + Cairo), `data-theme` tokens from docs/DESIGN.md, dark mode for staff.
3. `src/lib/env.ts`: Zod validation of `VITE_*`. If invalid, render `ConfigErrorScreen` (lists missing names only, never values).
4. `src/lib/supabase.ts` client (storageKey `tasmee3-auth`). `/health` page: checks env, DNS/fetch to `${url}/auth/v1/health`, and an RPC `ping()` (create migration `0000_ping.sql`, SECURITY DEFINER, returns now()). Show green/red with the specific cause (wrong URL, project paused, blocked by CORS/CSP, key rejected).
5. Base UI kit in `components/ui`: Button, Card, Input, Dialog, Toast, Tabs, Table, Badge, EmptyState, Skeleton, Spinner - both themes, RTL-correct, keyboard accessible. Storybook not required; add a hidden `/ui` demo route (dev only).
6. `vercel.json`: SPA rewrite + security headers from docs/SECURITY.md (CSP with the real project ref). `.env.example`, `.gitignore` (includes `.env*` except example, `.env.secrets.local`).
7. CI workflow: install, typecheck, lint, test, build, secret scan, bundle grep for `service_role`.
8. Link Supabase + Vercel + GitHub per docs/CLI-RUNBOOK.md; set Vercel public env vars; deploy preview + production.
Acceptance
- [ ] Production `/health` is green, shown in a screenshot.  - [ ] Wrong/missing env shows the ConfigErrorScreen (tested).  - [ ] CI green.  - [ ] Lighthouse a11y >= 95 on `/`.  - [ ] Report written.

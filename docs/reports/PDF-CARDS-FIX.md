# Student-card PDF size assertion

Date: December 1, 2026

## Cause and fix

Reproduced the failing Chromium test for printing all stored student cards. The generated PDF declares `/MediaBox [0 0 594.95996 841.91998]`, which represents A4 portrait within the renderer's rounding precision. The previous regular expression incorrectly required the textual dimension prefixes `595` and `841`.

`e2e/roster.spec.ts` now extracts numeric MediaBox coordinates, requires at least one page box and checks each declared page width and height against 210 x 297 mm converted to PDF points, with less than half a point tolerance. It continues to use `preferCSSPageSize: true`; the production printer and A4 CSS are unchanged.

## Verification

- Reproduced the original isolated test failure and inspected its actual MediaBox.
- Corrected isolated browser test: passed.
- Full Chromium Playwright suite: **57 passed**, no failed or skipped tests.
- Full Vitest suite: **214 passed** across 34 files.
- TypeScript check: passed.
- ESLint with `--max-warnings 0`: passed.
- Production build: passed.
- Existing non-blocking notices remain: React Router future flags, a test-context GoTrue client warning, and Vite's large-chunk advisory.

Checks used the installed Node entry points. Browser tests used the existing local server configured for the mocked Supabase test backend. Existing report images were backed up and restored around the browser runs.

No Docker commands or local pgTAP tests were run. The repository's new root `AGENTS.md` records the requested workflow without Docker and hosted Supabase deployment with `--use-api` for functions when needed. The user confirmed that the earlier migrations and frontend were already deployed; this test-only fix performs no hosted deployment.

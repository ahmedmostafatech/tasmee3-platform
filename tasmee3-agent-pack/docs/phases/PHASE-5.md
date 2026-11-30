# PHASE 5 - Hardening, operations, go-live
Goal: safe to put real children in front of it.
Tasks
1. Final CSP/headers (no inline scripts, self-hosted fonts); verify with curl and a header checker; fix violations.
2. Rate limits reviewed on every public endpoint; optional Turnstile captcha on staff login and after N failed student logins (feature flag).
3. `pg_cron` retention job (SPEC D10) + job to prune rate_limits; tested on a seeded DB.
4. Backups: weekly `pg_dump` GitHub Action to private encrypted storage + written restore drill (actually perform one into a scratch project and report the result).
5. Sentry (PII scrubbed: no names, no typed text), error boundaries, uptime monitor on /health, alert to the owner's email/Telegram.
6. PWA (installable, offline shell for the student app), image/audio sizes, code splitting, Lighthouse mobile >= 90 on student routes.
7. Accessibility audit with axe on all routes; fix serious/critical issues. Keyboard-only pass.
8. CI: full Playwright regression on preview, `pnpm audit` (fail on high), license check, secret scan, bundle scan for service_role/JWTs.
9. Docs: README, runbooks (rotate keys, restore backup, add/remove teacher, handle a privacy request, what to do if Supabase pauses), architecture diagram.
10. Independent security review: walk through docs/SECURITY.md line by line, attach evidence for each control, list residual risks.
Acceptance
- [ ] Every SECURITY.md control has evidence in the report.  - [ ] Restore drill succeeded.  - [ ] Zero high/critical audit or axe findings.  - [ ] Production checklist signed off by the human (domain, auth URLs, SMTP, admin MFA, test accounts removed).

# Public repository preparation audit

Date: December 1, 2026

## Scope and method

This review prepares the repository for a possible change to Public visibility. It is a bounded source/history/privacy review, not a complete penetration test, legal assessment or security certification.

- Reviewed the current tracked source, configuration, documentation, scripts and test fixtures.
- Examined all **15 reachable Git commits**, **366 historical file blobs**, including **324 text versions**.
- Checked for personal email addresses and Egyptian phone-like numbers, tracked environment files, private-key blocks, known GitHub/AWS/Supabase/Stripe/Google credential patterns, JWT-like values, credential-like assignments and sensitive archive/key filenames.
- Examined Git author/committer metadata and commit messages. Checked the local Git remote configuration for embedded HTTP credentials without printing its value.
- A separate visual review examined **42 distinct PNG blobs**: **28 current images and 14 historical versions**. The screenshots show application UI populated with synthetic test accounts and test PINs; no actual student/teacher personal information, live tokens, real credentials or TOTP secrets were identified.
- The dedicated gitleaks executable was unavailable. The audit used local Git/blob enumeration, structured pattern scans and manual classification. No hosted project or production data was accessed, Docker was not used and no deployment occurred. Official public documentation was consulted separately for README deployment/privacy references.

## Findings and cleanup

### No known server secrets or tracked private environment files found

No known-pattern private keys, live secret API tokens, service-role credentials, embedded JWT credentials, credential-bearing archives or actual phone-number candidates were identified in the scanned tracked content/history. Generic credential candidates were synthetic fixtures, token-construction code and translated labels.

Only the following environment examples are tracked, including across the examined history:

- .env.example
- tasmee3-agent-pack/.env.example

Actual local environment files are not tracked. Ignore rules now cover .env* generally, while explicitly preserving .env.example at any directory depth, including the agent pack. This also protects names such as .env.production and .env.staging that the older rules did not explicitly cover. Already tracked files are not removed by ignore rules alone; the tracked-file check was performed separately.

### Public client configuration replaced in examples

The environment example, legacy demonstration config and an earlier phase report included a concrete Supabase project URL/publishable client key. A Supabase publishable/anon client key is designed for use in browsers and is **not** a service-role/server credential; authorization depends on correctly configured RLS and server checks.

These example copies now use clear project/key placeholders to avoid coupling new checkouts and public documentation to the existing hosted project. The active application's ignored environment files were not edited. Functional production CSP configuration is intentionally unchanged; a public backend origin is not itself a secret.

### Generic email samples standardized

The staff-login email placeholder and its paired browser fixture now use teacher@example.invalid. Commented Supabase admin-email samples use admin@example.invalid. They were generic examples rather than identified personal accounts, but reserved domains avoid ambiguity when publishing.

URL-userinfo rejection fixtures use dummy credentials on reserved example domains. They remain in place because they test that credential-bearing media URLs are rejected; they are not actual logins.

### Residual Git metadata requiring owner awareness

**One real-looking mailbox identity from a common public email provider appears in author/committer metadata across all 15 examined commits.** Its value is intentionally not reproduced in this report, logs or chat. Public repository visibility exposes this historical Git metadata even after source files are cleaned.

No history rewrite was performed. The owner should decide whether that existing commit identity may be public before changing visibility. A no-reply Git email can be configured for future commits, but changing Git configuration does not remove historical metadata. Removing existing identities requires a separately authorized history-rewrite/republication process and coordination with any existing clones or cached references.

## Verification and limits

- Verified the tracked environment-file paths separately from ignore behavior.
- Verified .env, .env.local, .env.production, .env.staging and .env.secrets.local are ignored.
- Seven targeted media-reference tests passed; targeted ESLint for the changed login page/fixture and media tests passed.
- Final full validation after cleanup: **214/214 unit/component tests**, **57/57 Chromium browser tests**, TypeScript, ESLint and production build all passed. Existing non-blocking library/build notices remain.
- README validation confirmed all 18 explicit section anchors, repository-relative document references and 12 embedded PNG screenshots resolve. Official external documentation links were also checked.
- CI no longer starts a local Supabase database; its obsolete Docker-dependent job was removed to match the current workflow. The build fallback now points to the isolated test backend instead of a concrete deployed project.
- Screenshots were reviewed as actual UI evidence, not accepted merely because their names looked like test files.
- The absence of a known-pattern match cannot establish that every arbitrary string is harmless. Runtime cloud configuration, provider-side logs, external backups, unreachable Git objects and content outside this repository are not certified by this review.
- COPPA/privacy-by-design discussion in project documentation does not represent a claim of legal compliance or completed school/parent consent processes.

The remaining owner-email metadata decision is independent of the source cleanup and README work. Do not claim the historical identity was removed or the repository was made Public by this task.

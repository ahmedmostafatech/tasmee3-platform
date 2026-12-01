# Project workflow

The product specification is `tasmee3-agent-pack/docs/SPEC.md`. Keep existing unrelated working-tree changes intact.

## Verification and Supabase

- Do not use Docker, check its availability, start it or run local pgTAP tests that depend on it. This project intentionally uses a workflow without Docker.
- Verify changes with TypeScript, ESLint, unit/component tests, production builds and Playwright browser tests as applicable.
- Supabase migrations and deployments use the hosted Supabase project directly when authorized. Do not require a local Supabase stack as a prerequisite. Use `--use-api` for Edge Function deployment when needed.
- Never expose secrets or commit environment files. Do not change production data or deploy changes without authorization for that task.
- Distinguish current checks from historical reports. Do not claim tests or hosted deployment checks were run without confirming results.

# CLI RUNBOOK (what the agent runs, what the human must do)

## Inputs the agent can derive
The old `config.js` / `.env` holds the Supabase URL `https://<ref>.supabase.co` -> `PROJECT_REF=<ref>`. The anon key and URL are public values and may live in `.env.local` / Vercel env. Everything else is a secret.

## Human does once (agent must STOP and ask)
1. `gh auth login`, `supabase login`, `vercel login` (interactive) - or create tokens and export `SUPABASE_ACCESS_TOKEN`, `VERCEL_TOKEN` in the human's own shell (never pasted into chat).
2. Put `SUPABASE_DB_PASSWORD` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.secrets.local` (gitignored). Generate `STUDENT_AUTH_PEPPER` with `openssl rand -base64 48`.

## Agent steps
```
# tooling check
node -v; pnpm -v; supabase --version; vercel --version; gh --version
# supabase
supabase init            # if supabase/ is missing
supabase link --project-ref $PROJECT_REF
supabase start           # local stack for tests (Docker required)
supabase db reset        # LOCAL ONLY
supabase test db
supabase db push         # remote, only after local green; staging first if it exists
supabase functions deploy <name>   # per function
supabase secrets set --env-file .env.secrets.local   # functions secrets (never echo values)
# github
gh repo create tasmee3-platform --private --source=. --push   # or push to the existing repo
gh secret set SUPABASE_ACCESS_TOKEN   # value read from stdin/env, never from chat
# vercel
vercel link
vercel env add VITE_SUPABASE_URL production      # public values only
vercel env add VITE_SUPABASE_ANON_KEY production
vercel --prod            # or merge to main for Git deploy
```
Auth settings (site URL, redirect allow-list, MFA TOTP on, password length, email confirmation, captcha): use the Supabase Management API `PATCH https://api.supabase.com/v1/projects/$PROJECT_REF/config/auth` with `Authorization: Bearer $SUPABASE_ACCESS_TOKEN`. Verify the current field names in the official API reference first; if a setting cannot be changed via API, output a short dashboard checklist for the human instead of guessing.

## Bootstrap the first super admin (human runs, agent writes the script)
`pnpm tsx scripts/bootstrap-admin.ts you@example.com` reads the service role from the environment, creates/updates the user, sets `app_metadata.role = "super_admin"`, and prints "now log in and enroll TOTP MFA". The script never prints keys.

## Forbidden
`supabase db reset` against the linked remote, `DROP`/`TRUNCATE` on remote, committing `.env*` (except .env.example), force-pushing main, disabling RLS to "make it work".

## Troubleshooting first check (the "Failed to fetch" class of bugs)
1. Browser DevTools -> Network: which URL is the request going to? A `YOUR-PROJECT-REF` or typo host = wrong/missing env at build time.
2. `curl -s -o /dev/null -w "%{http_code}" https://<ref>.supabase.co/auth/v1/health -H "apikey: <anon>"` -> 200 expected. Non-200/DNS error = project paused or wrong URL.
3. Vercel env changes need a redeploy. The app must show the /health screen with the exact cause instead of a generic alert.

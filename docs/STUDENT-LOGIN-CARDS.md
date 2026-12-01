# Teacher access to student login cards

Open a class and choose **أكواد الدخول**. The teacher can read saved four-digit student numbers, copy one student's number and login link, copy all available numbers, or print one/all available cards. The class code is visible and copyable in the class header. Codes preserve leading zeroes. Printed A4 portrait cards include the student's name, class name/code and login link, with dashed borders for cutting.

Opening the tab, refreshing, copying, and printing never reset a number or create an account. Numbers are held only in the current page's memory; the application does not store them in browser localStorage or sessionStorage. Printing uses a separate document region so navigation, dialogs and unrelated page content do not print. The print region is cleared after printing or leaving the class.

## Existing students

Before this update, only a bcrypt verifier was persisted. No original number can be read from that record. Migration `0009` does not replace, enumerate, guess or bulk-reset existing credentials.

After a successful numeric login, the server saves an encrypted copy of that same number if none exists. This best-effort step never blocks a successful login. Numbers without a saved/readable copy are labeled **غير محفوظ للعرض**; only available cards are included in bulk copy/print, and the missing count is shown explicitly. The teacher can use **رقم دخول جديد** with the existing confirmation if a replacement is needed. Picture-password accounts receive no invented number.

## Server protection

Recoverable copies use AES-256-GCM with a random 12-byte IV and student-specific authenticated data. HKDF-SHA256 derives a separate encryption key from the existing `STUDENT_AUTH_PEPPER`; no new secret is needed. Keep that pepper unchanged. Bcrypt remains the login verifier.

Encrypted copies live in `private.student_login_cards`, outside the exposed students table. Clients have neither schema access nor table/RPC access. The Edge listing action verifies the signed-in staff account, active status and class ownership. Administrator overrides retain the existing MFA requirement. Viewing codes is audited without numbers or ciphertext in audit metadata, and responses use `Cache-Control: no-store`.

New student creation and explicit reset commit the verifier and encrypted copy in one database transaction. Legacy backfill locks and rechecks the verifier so an old login cannot restore a number superseded by reset. A verifier-change trigger invalidates stale encrypted copies. The list RPC returns an ordered JSON array, avoiding truncation at the Data API's default row limit.

## Deployment

1. Validate migrations through `0009_recoverable_student_login_cards.sql` and run `supabase test db` in local/staging Supabase first. Avoid replaying initial migrations if earlier updates were applied manually; reconcile migration history.
2. Apply migration `0009` to the intended hosted project. It does not reset existing numbers.
3. Deploy both affected Edge Functions from the project root:
   ```powershell
   corepack.cmd pnpm dlx supabase functions deploy teacher-roster-create
   corepack.cmd pnpm dlx supabase functions deploy student-auth --no-verify-jwt
   ```
   Staff endpoints retain JWT verification. `student-auth` remains the intentionally public login endpoint with its existing input, secret and rate checks.
4. Build and deploy the frontend.
5. In staging, confirm an owning teacher can reprint saved numbers after reload, another teacher cannot read them, a student's normal login still works, and a legacy numeric login makes the same original number available. Verify reset replaces the previous number, preserves progress and updates the saved card. Check physical A4 output with a larger class before distribution.

No migration or hosted deployment is performed merely by editing these files.

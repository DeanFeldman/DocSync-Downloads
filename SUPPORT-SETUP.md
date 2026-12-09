# Support forum setup

Use a dedicated Supabase project to isolate support accounts from DocSync document data.

1. Create a Supabase project. In SQL Editor run the entire `supabase/support.sql` file once, then `supabase/support-hardening.sql`. Existing installations need only the hardening file. It is transactional and safe to run again; it does not delete existing posts or accounts. It deliberately enforces the already-agreed public reading policy.
2. In Authentication enable Email/password and email confirmation. Set minimum password length to at least 8. Configure Auth rate limits and production SMTP before inviting users; test confirmation and recovery delivery. The current frontend does not render a CAPTCHA widget: do not enable mandatory CAPTCHA without integrating and testing one first. Database posting limits remain enforced independently.
3. In Authentication URL Configuration set Site URL to the actual published support page (for default GitHub Pages: https://deanfeldman.github.io/DocSync-Downloads/support.html). Allow that exact URL and the same URL with query strings for thread redirects. Do not allow arbitrary external domains.
4. In project Connect/API Keys copy the project URL and publishable key (sb_publishable_...). In GitHub repository Settings > Secrets and variables > Actions create SUPABASE_URL and SUPABASE_KEY. Never use a secret/service_role key. In Settings > Pages select GitHub Actions as the deployment source. The Pages workflow generates docs/support-config.js in the deployment artifact; values are not committed but remain public in the browser. Run the Deploy DocSync Pages workflow and verify success.
5. Register and confirm your own account on the support page. Copy your user UUID from Authentication > Users. In SQL Editor run:
   ```sql
   insert into public.support_admins(user_id) values ('YOUR-USER-UUID');
   ```
   Sign out and back in. To revoke admin access delete that UUID from support_admins.
6. Test with two ordinary accounts and one administrator. Verify registration, recovery, deep-link login, drafts, search, replies, moderation, status, script-like text, and direct API attempts to spoof authors or change roles/status. Verify signed-out reads succeed and all signed-out writes fail. Test desktop and mobile.
7. Configure database backups and test restore including Auth users, role assignments, threads and replies. Confirm plan costs, backup retention, export and recovery requirements before public launch.

## Visibility and moderation

Anyone can read threads and replies, including without an account. Signed-in users can reply to open/answered threads. Email addresses are not displayed; authors use pseudonymous IDs. No ordinary-user editing or deletion; administrators can remove posts and resolve/reopen threads. Account deletion is handled by administrators in Supabase Auth and cascades to authored threads (including their replies) and authored replies. Explain this to users before launch. Retention is indefinite until deletion; establish a published retention and removal process before launch. Drafts are stored in the current browser tab's session storage, scoped by user. Do not post confidential content.

Basic database posting limits are five threads per hour and five replies per minute per account. Enable Auth abuse controls separately. The existing GitHub support route remains a fallback during setup. No document uploads or telemetry.

This implementation requires live integration testing; the repository changes alone do not provision Supabase or verify production security.

## Build, deployment and verification

Use Node 24 and run `npm ci`, `npm test` and `npm run build`. Local builds without environment configuration remain disconnected. Production builds require both Actions secrets and reject secret/service-role keys. The SDK is pinned by the lockfile and bundled locally; the page permits only same-origin scripts, rejects inline scripts, suppresses referrer information and restricts production connections to the configured Supabase host. GitHub Pages cannot set every security header (for example `frame-ancestors`); a meta policy is not a substitute for all server headers.

The Pages workflow tests before deployment and uses an artifact name unique to the run and attempt, avoiding duplicate `github-pages` artifacts on reruns. Settings > Pages must use **GitHub Actions**, not a branch build, which would publish the empty placeholder configuration. After deployment, check the real support page, confirmed account login, posting, recovery email, admin replies and direct unauthorized API requests. Never paste service keys into the browser or repository.

Local tests execute the actual SQL in an isolated PostgreSQL engine with separate anonymous, ordinary-user, second-user and administrator identities. They cover role escalation, spoofed authors/badges/timestamps, moderation, account cascades, email confirmation, closed threads, rate limits and snapshot restore. Frontend tests cover drafts, expired sessions, safe rendering, pagination and asynchronous account changes. This does not prove production Auth/email configuration or managed backups.

## Recovery and operational ownership

Before public launch record the selected Supabase plan's actual cost and backup/export retention. Keep an encrypted, access-controlled database backup including Auth users, support tables, functions, policies and administrator membership; never place backups in this public repository. Test restore into a separate project and verify account login, author/reply relationships and row-level permissions before directing clients to a restored instance. Record who performs backups and handles removal requests. Removing an Auth account cascades through its threads and replies; check ownership using the signed-in request's author UUID before removal. The local snapshot test checks structural recovery only, not the hosted backup schedule or SMTP.

## #93 launch gate

- [x] Local frontend and PostgreSQL authorization tests; dependency audit and bundled client.
- [x] Apply the hardening migration to the intended Supabase project. Applied with the user's explicit approval on 9 December 2026; the hosted SQL editor returned `Success. No rows returned`.
- [ ] Merge/deploy the tested site and verify nonempty public configuration on the published page.
- [ ] Confirm production SMTP, email confirmation, exact redirect allowlist and Auth rate limits.
- [ ] Exercise the published forum with two ordinary accounts and an administrator, including recovery and mobile keyboard navigation.
- [ ] Confirm hosted backup retention, owner and a recovery drill.
- [ ] Remove the temporary GitHub fallback only after the hosted forum passes these checks; then close #93.

Existing installations: run `supabase/public-read.sql` once to enable guest reading. Fresh installations already include the policies. Review existing posts for private content before enabling public access.

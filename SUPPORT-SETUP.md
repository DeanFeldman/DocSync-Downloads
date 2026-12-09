# Support forum setup

Use a dedicated Supabase project to isolate support accounts from DocSync document data.

1. Create a Supabase project. In SQL Editor run the entire `supabase/support.sql` file once.
2. In Authentication enable Email/password and email confirmation. Set minimum password length to at least 8. Configure CAPTCHA and production SMTP before inviting users; test confirmation and recovery delivery.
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

Existing installations: run `supabase/public-read.sql` once to enable guest reading. Fresh installations already include the policies. Review existing posts for private content before enabling public access.

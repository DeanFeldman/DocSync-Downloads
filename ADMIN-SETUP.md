# Developer dashboard

The owner-only dashboard is served from `/admin/`. Its static HTML is public; all statistics and team information require authenticated owner-only Supabase RPCs. Ordinary accounts and support staff receive no dashboard access. After an owner signs into Support, a Dashboard button appears in the top navigation only after server confirmation of ownership. It is hidden on logout, account changes, recovery or a failed lookup.

Build with the same existing public Supabase configuration as support (`SUPABASE_URL` and `SUPABASE_KEY`). Only a publishable key is accepted; never configure a service-role key. Pages bundles the client locally and narrows CSP connections to the configured project. Google or email/password sign-in shares the existing website identity session (`docsync-support-auth`) so opening the dashboard does not require a second login. Role authority remains separate and is checked on the server. Previously signed-in owners who only used the earlier standalone dashboard may need to sign in once to this shared website session.

The development repository owns the authoritative migration, database tests, ownership/recovery and rollback procedure: `analytics/product-dashboard.sql`, `analytics/product-dashboard-schedule.sql`, `docs/product-dashboard-102.md`. Apply the migration and separately bootstrap a reviewed confirmed owner before using this site. No support membership or legacy admin claim automatically becomes a product owner. The team page requires review/confirmation before granting or revoking either role, and the server prevents removal of the last owner.

Add the exact deployed `/DocSync-Downloads/admin/` callback to the Supabase auth redirect allowlist, preserving all existing support/app redirects. This does not require changing Google provider credentials. There is no additional paid charting/hosting service.

Run `npm test` before publication. PR checks build with synthetic public values; the main-branch Pages deployment uses the existing production secrets. The database migration tests run in the private development repository. Check the deployed URL signed out, as an ordinary user, support staff and an owner. UI mock tests are not evidence of real Google/email login. A revoked owner's next data request is rejected even if their browser still holds an old token.

Statistics use opted-in production samples and finished UTC days. Hidden small cohorts must not be interpreted as zero failures or 100% success. Session contributions are not unique users, and installer downloads are separate counts including repeats. The page exposes no raw events, collector settings or retention controls. Role-management audit records are separate administrative account records.

Current rollout: owner-audit automatic expiry is not enabled; it requires explicit approval before scheduling permanent removal of records older than 365 days. Existing product-analytics retention is unchanged.

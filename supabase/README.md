# Shared backend setup

The GitHub Pages UI uses Supabase Auth and Postgres directly with a public publishable key. RLS enforces authority membership independently of browser code. No service-role key belongs in the frontend, GitHub repository, or browser.

## Live project

The FindMyTree project is `lykqikjuzzlghjwdolpo` in Singapore. All migrations are applied. Public connection settings are in `static/config.js`. The private bootstrap allowlist contains the owner-provided Gmail address, configured directly in the database rather than published in source.

## Google login configuration

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), create a **Web application** OAuth client. Configure branding/audience with basic `openid`, email and profile scopes only.
2. Authorized JavaScript origin: `https://stanleywoosweeleong.github.io`.
3. Authorized redirect URI: `https://lykqikjuzzlghjwdolpo.supabase.co/auth/v1/callback`.
4. In [Supabase Google provider settings](https://supabase.com/dashboard/project/lykqikjuzzlghjwdolpo/auth/providers?provider=Google), enable Google and paste the client ID and secret. Keep the secret out of GitHub, frontend configuration, screenshots and chat.
5. In [Supabase URL configuration](https://supabase.com/dashboard/project/lykqikjuzzlghjwdolpo/auth/url-configuration), set Site URL and add redirect URL `https://stanleywoosweeleong.github.io/findmytree/static/`.
6. Allow new Google sign-ups so applicants can request approval. Disable unused email/password sign-in. If the Google OAuth application is in testing mode, add the administrator and pilot applicants as Google test users; publish the OAuth consent configuration when ready for broader use.

The bootstrap owner signs in through Google with a verified email. An Auth trigger creates their administrator flag only when the server-controlled provider is Google and the verified email matches the private allowlist. No other Google login grants staff or administrator privileges automatically.

## Administrator workflow

1. Sign in with the bootstrap Google account and open **Staff approvals**.
2. Add the actual council(s), then use **Grant myself field access** for councils where the administrator also needs to register or inspect trees.
3. Other users sign in with Google and submit their council/organisation name. They remain pending and cannot write tree records or read private reports.
4. Assign a council and approve the request. The user reloads the app to see staff controls. Reject / revoke removes all council memberships for that applicant immediately at the database level.

Only a project owner can add another bootstrap administrator through SQL. Ordinary approval only grants council membership, never administrator privileges. No invitation emails are sent.

For another deployment, apply all migration files in order, configure an owner email in `ft_private.admin_bootstrap`, and replace the public URL/key in `static/config.js`. Build using `npm ci && npm run build` and push source, lockfile and generated bundle together.

## Access model

- Anyone: read authority names, visible tree records, community observations and the public report summary of a tree (`ft_tree_reports`: problem, date, status, handling council; no descriptions, photos or reporter details); submit a report. No report-list or council inspection-note access.
- Anyone signed in with Google (contributor): map community trees (no council) and add observations to them (`20261206010000_community_mapping.sql`). An observation's council is always copied from its tree by a trigger, so contributors cannot write to council trees.
- Assigned staff: register trees, inspect trees and triage reports in their assigned authorities, and take over community trees with `ft_claim_tree` (moves the tree's observations and reports to the council). Memberships cannot be edited by app users.
- Editing records: `ft_edit_tree(tree, details, council)` updates road, landmark, town, district, state, species and planting date (administrators: any tree and any council in the tree's state; staff: their council's trees, and community trees in their state, which they may take over). Each change is kept in `ft_tree_edits` (readable by administrators and the tree's council). Moving a tree to another council moves its inspections and reports with it.
- Administrators: triage reports without a council and hide or restore records with `ft_set_tree_hidden`. Hidden trees are invisible to everyone else and cannot be changed.
- Feedback (`ft_feedback`, `20261206020000_pilot_safeguards.sql`): anyone can send it; only administrators can read it. The sender's account ID is stored when signed in. Administrators read it on its own **Feedback** screen through `ft_feedback_inbox()` (`20261207040000_feedback_inbox.sql`), which adds the signed-in sender's Google name and email so they can reply: **Reply in Gmail** opens a Gmail draft in a new tab (greeting, the original message quoted, signed "FindMyTree team"), with a plain email link for other apps; WhatsApp and Call appear when an anonymous sender typed a phone number. Signed-in senders are not asked for contact details. Administrators can delete feedback (`20261207050000_feedback_delete.sql`); others cannot.
- Hourly limits: 100 trees and 150 observations per account. Reports and feedback are limited per source (`20261207020000_per_source_report_limits.sql`): 30 reports and 10 feedback messages an hour for each signed-in account, or else for each connection address (kept only as a one-way fingerprint, deleted after a day). A backstop of 3,000 reports and 1,000 feedback messages an hour in total protects the database. Retrying a record that already exists is never blocked, so offline uploads stay safe. Administrators are not limited. Mobile networks can put many phones behind one address; raise the per-source numbers if genuine reporters hit them. A sender who keeps changing address can still reach the backstop; the person check below closes that gap.
- **Person check (CAPTCHA)** (`20261207030000_captcha_gate.sql`, Edge Function `supabase/functions/public-submit`). When `turnstileSiteKey` is set in `static/config.js`, visitors who are not signed in send reports and feedback through the Edge Function: it checks a Cloudflare Turnstile token, then calls `ft_public_submit` with the service key Supabase provides, passing a one-way fingerprint of the sender's address so the per-source limits still apply. `ft_private.settings` `require_captcha` = `on` then refuses anonymous reports and feedback sent any other way. Signed-in people are not asked. A passed check also earns a 10-minute pass for that connection (signed by the function), so several saved reports and a feedback message need one check; the hourly limits still apply. The check opens only when the visitor acts (a new report, Retry, Sync now); background uploads use a valid pass or wait. To set up: create a Turnstile widget in Cloudflare for `stanleywoosweeleong.github.io`; put its secret key in Supabase → Edge Functions → Secrets as `TURNSTILE_SECRET_KEY`; put its site key (public) in `static/config.js` as `turnstileSiteKey` (done: the widget is set up for the live site); deploy; then run `update ft_private.settings set value='on' where key='require_captcha';`. To switch off: set it back to `off` and remove the site key. Deploy the function with JWT verification off (it does its own check): `supabase functions deploy public-submit --no-verify-jwt`.
- A planting claim the rules refuse no longer stops its tree from uploading (`20261207010000_planting_claim_keeps_tree.sql`): the tree is saved, and the app tells the planter on the sync screen that the claim was not accepted.
- Reports concerning registered trees must match the tree's authority (composite foreign key). Reports about unregistered trees accept a district or Not sure and wait for administrator assignment. District selections are not verified geographic boundaries.
- Inspections are immutable through the client API. The inspection RPC updates the current tree condition and adds history atomically under invoker rights/RLS.
- Only condition and report status are client-updateable; authority, authorship, location and timestamps cannot be reassigned through updates.
- Public records exclude user IDs. Inspection authorship (`created_by`) is not readable by any client.
- **Phone notifications** (`20261207060000_push_notifications.sql`, Edge Function `supabase/functions/push-notify`). Staff and administrators can turn them on in **Settings → Notifications** (on iPhone, only after adding FindMyTree to the Home Screen). Three alerts: a new report with no council → all administrators; a report reaching a council (new, or assigned later) → that council's staff; new feedback → administrators. The person who caused the event is not alerted. Database triggers queue messages in `ft_private.push_outbox` and call the function through `pg_net` (URL in `ft_private.settings` `push_function_url`); the function encrypts and sends them (Web Push with VAPID), and forgets phones that have unsubscribed. Delivery is reliable (`20261207080000_push_reliable.sql`): each alert is one row per device, kept until the push service accepts it; if the service is busy or does not answer, a `pg_cron` job (`findmytree-push-retry`, every minute) asks again after two minutes, up to six tries within a day. Only real browser push services (Google, Apple, Mozilla, Microsoft) are accepted, and a device registered by one account cannot be moved to another. Only the database can make the function send: its call carries `push_poke_secret` from `ft_private.settings`; other calls are refused without touching the database, and the phone key is kept in memory. Each feedback message gets its own notification. Its signing keys are created on first use and kept in `ft_private.settings`, so no secret needs setting. Deploy with `supabase functions deploy push-notify --no-verify-jwt`. Alerts not delivered within a day are dropped. Alerts are written in each phone's app language (English, Malay, Chinese or Tamil; `20261207070000_push_language.sql`): the app sends its language when notifications are turned on and again when the language changes, and the function translates the alert title (report problem types included). The person's own words (feedback, road names) are sent as written. Signing out stops alerts on that device.

## Verification

`sh tests/backend/run.sh` launches an isolated PostgreSQL 17 container and tests actual policies: cross-authority writes, self-escalation, public report privacy, private inspection notes and staff triage. It uses a minimal Auth UID function, not production credentials. Run live Auth/Data API smoke tests after applying the migration as well.

## Plantings and certificates

`ft_plantings` holds one claim per tree: planter, private name for the certificate, planting date, status (Pending / Acknowledged / Not verified) and certificate number (`FMT-YYYY-NNNNN`). Planters read their own rows; council members read claims for their trees; administrators read all. `ft_review_planting` (council or administrator; not one's own claim unless administrator) acknowledges or declines. `ft_set_nickname` lets the planter or an administrator name the tree. `ft_tree_planting` gives the public only status and date. Claims arrive with the tree through `ft_sync_record`, so they work offline.

## Data retention

Report status is **New → Acknowledged → Resolved**. A nightly `pg_cron` job (`findmytree-nightly-purge`, 03:17 Malaysia time) runs `ft_private.purge()`:

- trees hidden by an administrator for 30 days are deleted with their observations; reports about them are kept but unlinked;
- reports resolved for 90 days lose their photo and description (the problem, location, dates and outcome stay);
- feedback older than one year is deleted.

Run it by hand with `select ft_private.purge();` (as the database owner). Un-hiding a tree within 30 days cancels its deletion.

## Operational limits

Photos are compressed JPEGs stored alongside records in Postgres for the pilot. Move them to access-controlled object storage before a large rollout. Lists are fetched in pages but the entire inventory is rendered; use viewport queries for large inventories. Public reports need no login; with the person check switched on (see above), they pass Cloudflare Turnstile and the per-source hourly limits. Database constraints cap each report's size, but are not abuse prevention. Set backup/retention policies and usage alerts in the project dashboard. There are no email alerts (phone notifications are described above) and no automatic boundary routing.

Local browser records remain on their original devices. They are not automatically uploaded when shared mode is enabled; export and review them before a deliberate import. The Python SQLite server remains an optional development fallback and is separate from the Supabase data store.

## Offline uploads

`ft_sync_record` is a security-invoker RPC. Existing RLS and column grants enforce the current user’s authority on each retry. UUIDs generated when saving on the device are reused for subsequent attempts. `ON CONFLICT DO NOTHING` prevents duplicate records after response loss. Inspections store the device observation time separately from the server arrival time; current condition changes only when the observation is at least as recent as the recorded condition. The original inspection RPC also delegates to this path for older clients.

The outbox and photos stay in browser IndexedDB until uploaded, and synced receipts remain available on that device. Staff queues are bound to the original user ID in the application; this is not encryption against someone with physical access to browser storage. Sign out on shared devices and do not clear unsynced data. The public inventory is cached; private report/inspection caches are namespaced by user ID. Offline permissions are only a capture convenience and never bypass server-side authorization when syncing.

Security review: no database-policy findings were reported for the offline migration. Supabase reports the existing Auth setting [Leaked Password Protection Disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). The app uses Google login; disable unused email/password authentication or enable that protection before offering password login.

## District reporting and triage

The district-reporting migration allows a null report authority. A security-invoker trigger derives the authority for linked trees and places new district-based unlinked reports in central triage. Anonymous reporters cannot read that queue. Administrators have explicit read/update policies and may use `ft_assign_report`; the trigger rejects authority changes by ordinary staff. No reporter's home council or membership is used to decide whether they can submit a report. Older clients' council-selected reports remain supported, including queued offline records.

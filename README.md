# FindMyTree

**[Open the app on GitHub Pages](https://stanleywoosweeleong.github.io/findmytree/)**

GitHub Pages publishes `main` from the repository root. The root `index.html` opens `static/index.html`; relative assets work under `/findmytree/`. Pushes to `main` trigger GitHub’s built-in Pages publishing.

**GitHub Pages now connects to the shared Supabase backend.** Tree records persist across devices; staff use Google sign-in followed by administrator-approved authority memberships. Reports linked to known trees reach their council; unassigned reports go to administrator triage. Google sign-in is configured. Administrators add councils and approve staff. Email alerts and automatic geographic routing are not enabled.

The original browser-local pilot remains available only when Supabase connection settings are absent. Its records are not uploaded automatically. If old local records exist, use **Export previous local records** to preserve them. The Python server remains a separate optional backend for development.

A mobile-friendly pilot for local authorities starting a tree inventory from zero. Register trees using phone GPS, a map pin, road/site and landmark; identify them on return visits using photographs. Automatically generated permanent IDs remain separate from coordinates.

## Shared backend

Supabase integration provides shared records, Google sign-in with administrator approval, authority-scoped permissions and private report/inspection access. Follow [backend setup](supabase/README.md). Set the public connection settings in `static/config.js`; an unconfigured GitHub Pages deployment continues to use the explicitly labelled local pilot. Existing local records are not uploaded automatically.

**Keeping the free database awake.** Supabase pauses a free project after about a week of low activity; the app still opens, but sign-in, sync, reports and alerts stop until the project is restored in the Supabase dashboard. The "Keep database awake" workflow (`.github/workflows/keep-alive.yml`) reads one tree every three days with the public key from `static/config.js`, so no secret is needed. Run it by hand from the Actions tab to check it. If it fails, it opens an issue titled "Database not answering: restore it in Supabase", assigned to the repository owner (a GitHub app notification and an email), with the steps to restore the project; later failures add a comment, and the next successful run closes it. To test the alert, run the workflow by hand with "Pretend the database did not answer" ticked, then run it again normally. GitHub turns off scheduled workflows in a public repository after 60 days with no commits; the Actions tab then offers to turn it back on. Supabase Pro is never paused, so move to Pro before a public launch.

## Run

Requires Python 3.12 or later. No Python packages or build step are required.

```sh
export STAFF_TOKEN='replace-with-a-long-random-private-key'
python server.py
```

Open http://localhost:3000. Staff sign in using the configured key. Without `STAFF_TOKEN`, public reads and reports work but staff actions are disabled. Set `PORT` to change the port and `TREE_DB` to change the SQLite file (default `data/trees.sqlite3`). Back up that database before upgrades. Never commit keys or the database.

GPS requires HTTPS except on localhost. The map uses Leaflet from unpkg and OpenStreetMap tiles; fonts use Google Fonts. These need internet access. Coordinate entry and road/landmark forms remain available when the map cannot load. Respect OpenStreetMap's tile usage policy; select an appropriate tile provider before wider rollout. Photos are resized to JPEG in the browser and stored in the database.

## Included

- Empty inventory by default; no invented tree or council records.
- Interactive map, district/condition filters, road/town/authority/ID search.
- Staff registration with automatic ID, coordinates, reported GPS accuracy, manually confirmed administrative fields and road/landmark.
- Nearby-tree warnings within at least 30 metres (expanded for reported GPS uncertainty), without automatically assuming a match.
- Tree photos, navigation links, planting date where known, and append-only dated inspection history.
- Public reports for existing or unregistered trees, reference receipts, protected staff inbox and review statuses.
- Shared SQLite persistence and server-side validation; staff mutations and report details require an access key.

## Python pilot boundaries

This is a working pilot, not a public production deployment. Staff share one access key; it is held in browser session storage. All staff can access all districts. Tree records and inspection notes/photos are public, so do not enter personal or sensitive information in them. Public reports are staff-only. Use a controlled pilot dataset.

Before public rollout: add named staff accounts, authority-scoped permissions, audit logs, rate limits/spam controls, request timeouts and a production reverse proxy with HTTPS; establish photo retention/privacy practices and backups. The Python standard-library HTTP server is intended for the pilot, not internet production hosting. Large inventories will require pagination, separate photo storage and spatial indexes.

Address suggestions/reverse geocoding, official boundary-based routing, officer assignments, email alerts, report-to-tree relinking, public status lookup and multi-sample GPS capture are not yet implemented. Administrative names are entered by staff, not verified against official boundaries. Unidentified public reports go to the shared inbox for review. A browser GPS accuracy estimate does not guarantee trunk-level accuracy. A replacement tree should be registered separately from a dead/removed tree.

## Verification

```sh
python -m unittest discover -s tests -v
node --check static/app.js
```

API tests use a temporary database and verify authorization, registration, persistent inspection history, unregistered public reporting, report triage and invalid inputs.

## Offline field recording

Open the [app’s direct URL](https://stanleywoosweeleong.github.io/findmytree/static/) while connected, sign in, and wait for **Ready for offline recording**. The authority directory and loaded inventory are cached. Bookmark this direct URL or add it to your home screen; the repository/root redirect itself is not available offline.

- Save tree registrations, inspections and public reports, including compressed photos, with no connection. Each submission is committed to IndexedDB before any upload is attempted.
- The **Sync status** panel distinguishes waiting, needs attention and synced records. **Sync now** retries uploads; reconnecting and keeping the app open also resumes the queue automatically.
- Reopening the prepared app offline restores the saved work. Uploading staff records requires the original Google account and current council permission. Expired sessions may require another online sign-in. Other accounts cannot see or upload those queued records through the app.
- Retries use stable UUIDs. A lost response does not duplicate the tree, report or inspection. Tree registrations upload before their dependent inspections; older inspection observations are retained without replacing a newer condition.
- Maps, navigation and new sign-ins need connectivity. Map tiles are **not** downloaded for offline use. You can record GPS or enter coordinates and landmarks without a basemap; phone GPS still needs location permission.
- Private inspection history is available offline only if previously opened on that device. Administrative approvals and report-status changes remain online-only.
- Keep browser/site data intact until uploads finish. Browser storage can be cleared or evicted; avoid private/incognito mode, use **Export device backup**, and sync before moving devices. The browser may grant persistent storage, but it is not guaranteed. Uploads are not guaranteed while the browser is closed.

### Community mapping and councils

Anyone who signs in with Google can map trees and add observations, anywhere. A council is optional:

- Trees mapped without a council are **Community recorded**. Their records and observations are public, like every tree record.
- Approved council staff can still file trees under their council (**Council: …**). Council inspection notes stay visible only to that council.
- When a council joins, its staff open a community tree and choose **Take over for …**. The council then manages the record, its observations and its reports.
- **Edit details** fills in or corrects a tree record (road, landmark, town, district, state, species, planting date). Administrators can edit any tree and choose or change the council looking after it; council staff can edit their council's trees and community trees in their state, and take those over from the same form. Every change is logged with who made it and when.
- Reports about council trees go to that council. Every other report is handled by FindMyTree administrators. If no council-managed tree is within 2 km, the reporter is told: *"Report recorded, but no council is assigned to this area yet. This report will be handled by a FindMyTree administrator."*
- Each tree page shows a public summary of its reports (problem, date, status, who handles it). Descriptions and photos stay private.
- Anyone can flag a record with **Record is wrong / duplicate**. Administrators can **Hide this record** from the public and show it again later.
- Names and email addresses of the people who add records are not shown publicly.
- **About & privacy** (link under the map) explains what is public and private. **Send feedback** (same place, and in the account screen) reaches administrators, who read it on the **Feedback** screen (on phones, under **Manage**) and can reply in Gmail.
- Hourly limits stop flooding: 100 trees and 150 observations per account; 30 reports and 10 feedback messages per account or connection, with an overall backstop.
- A quick person check (Cloudflare Turnstile) before a signed-out visitor's report or feedback is sent, once switched on (see `supabase/README.md`). Signed-in people are not asked.
- **Phone notifications** for staff and administrators, on by default: after signing in, a phone that already allows notifications is subscribed at once, otherwise a banner offers them with one tap (on iPhone it asks to add FindMyTree to the Home Screen first). Turning them off in Settings → Notifications is remembered on that phone. Alerts: new reports without a council and new feedback alert administrators; reports for a council alert that council's staff. Tapping one opens the report or the Feedback screen. Alerts come in the language the app is set to on that phone. On iPhone, add FindMyTree to the Home Screen first.

### Plant a tree: nicknames, verification and certificates

Anyone signed in with Google who planted a tree can claim it when registering it:

- Tick **I planted this tree**, give it a **nickname** (public, up to 40 characters), and confirm the name for the certificate and the planting date.
- A claim needs a **photo** and **phone GPS within ±30 m** (the database enforces both). One planter per tree; only the person who registered the tree can claim it.
- The **council** that looks after the tree, or a FindMyTree **administrator** for community trees, verifies it under **Plantings to verify**: *Acknowledge planting* issues a certificate number; *Can't verify* needs a reason that the planter sees.
- **My trees** lists the trees you planted and their status. Acknowledged plantings have a **digital certificate** that only the planter and administrators can open. **Save as PDF / Print** makes an A4 PDF on the device: phones open the share sheet (Save to Files, Print, WhatsApp…), computers download it. The app does not use the browser print command, because iOS ignores it in an app added to the Home Screen. The public sees the nickname and "Planted by a community member", never the planter's name.
- Every tree's page has a **Growth timeline**: planting, registration and each observation, grouped by the tree's age (*Year 1* is the first twelve months after planting; without a planting date, by calendar year). It shows the age at each check, a strip of photos to compare growth over the years, and, for people who can add observations, a reminder when the tree has not been checked for over a year. *Newest first / Oldest first* switches the order (remembered on that device).
- No QR tags (they cost money and damage growing trunks) and no CO₂ estimates (no agreed per-species method yet).

### Help, Settings and languages

- The menu (the bottom tab bar on phones) has **Help** and **Settings** for everyone. Council staff and administrators also get **Manage** on phones, which holds the Report inbox, Plantings to verify and Staff approvals; on computers these stay in the side menu.
- **Help** is a short how-to guide (finding trees, reporting, registering, planting and the certificate, the growth timeline, working offline, staff tasks, settings) with **About & privacy** and **Send feedback** folded in.
- **Settings** chooses the language, light/dark mode (or match the phone) and the text size (standard, large, extra large). Choices are saved on the device. Double-tap zoom is turned off; pinch zoom still works.
- **Languages:** English, Bahasa Melayu, 中文 and தமிழ் (`static/i18n.js`). On the first launch a full-screen picker asks which language to use, each choice written in its own language; the choice is saved on the device, so later launches open straight in that language, and it can be changed any time in Settings. Someone who never chose a language before this picker existed sees it once. Translated so far: the menu, dashboard, sync bar, account, Help, Settings, About & privacy and feedback. Forms, tree pages and staff tools are still English. The translations were drafted by machine and should be checked by native speakers.

### Reading outdoors, dark mode and text size

On phones the app uses larger text (at least 12 px, body text 14–15 px, form fields 16 px so iOS does not zoom), heavier weights and darker greys (at least 7:1 contrast on white) so it stays readable in bright sunlight. Dark mode and the larger text sizes are generated from the same rules. After changing `static/style.css`, run `python3 scripts/css_variants.py` to refresh the generated blocks at the end of the file.

**Scroll rails on the map (phones).** A one-finger swipe on a map pans it, which makes the page hard to scroll past the map. Two invisible 42 px strips along the map's edges (the left one from below the zoom buttons to the bottom; the right one from the top to just above the map credits) take vertical swipes and scroll the page instead; a tap on either jumps to the tree list. The same idea is used in the Wind Accumulation app.

### Quick tree registration for officers

Officers attending a tree only need three things: the pin, the condition and a photo. **Register a tree** starts GPS straight away and fills in everything else, which stays editable under **Address & more details**:

- **Road, town, district and state** come from an OpenStreetMap street-level lookup of the pin. Without a connection, they are copied from the nearest registered tree (district/town within 1 km, road within 100 m). Values the officer types are never overwritten.
- **Take over** is offered only to councils in the same state as the tree (the database enforces this too, for administrators as well).
- **Council** is chosen automatically only when the pin is within 2 km of trees that one of the officer's councils already manages. Anywhere else the tree is saved as a community record unless the officer picks a council (needed for a council's very first tree).
- If the phone reports accuracy worse than ±30 m (typical of laptops and weak GPS), a warning asks the officer to tap the map at the tree.
- Photos are resized to 1000 px (JPEG quality 0.7), usually 100–150 KB.
- **Landmark** is optional (saved as "Not recorded"); a missing town uses the district.
- If the district cannot be worked out, saving opens the details and asks for it.
- In **Report inbox**, **Register this tree** on an unlinked report copies its pin, road, landmark and district and sets the condition to *Needs attention*. The public report's photo is not copied, because tree records are public and report photos are staff-only. The report is not yet linked to the new tree automatically.

### Install as an app and updates

Each open page learns which version it was opened with (a fingerprint of all saved app files) and, on every check, the latest version. Any page older than the latest shows **A new version is ready**, including a tab left open while another tab or the installed app already downloaded the update. The page footer shows the version date. The dashboard cards open the matching trees, and **Plant a tree** opens registration with *I planted this tree* ticked.

The manifest `id` is the absolute path `/findmytree/static/`. Chrome resolves `id` against the site root, not the app folder, so a relative id such as `"./"` would make FindMyTree share one identity (and icon) with every other app on stanleywoosweeleong.github.io that does the same.

FindMyTree is an installable Progressive Web App with its own icons (`static/icons/`). Open the [direct URL](https://stanleywoosweeleong.github.io/findmytree/static/) and choose **Install app** (Chrome/Edge/Android) or **Share → Add to Home Screen** (iPhone/iPad). It then opens full-screen and starts from the copy saved on the device, with or without a connection.

Deploying changes needs no version bump and no build step for the service worker — just push. GitHub Pages publishes in a minute or two. Each time the app opens or returns to the foreground online, `static/sw.js` re-downloads every app file, compares it byte-for-byte with the saved copy and, if `index.html` or any other app file changed, stores the complete new version and shows **A new version of FindMyTree is ready · Refresh**. Nothing reloads until the user taps Refresh, so forms in progress are not lost; if they dismiss it, the new version loads on the next launch. A failed or partial download never replaces the saved app. When adding a new file the app needs offline, add it to the `SHELL` list in `static/sw.js`.

### Five-minute council demonstration

1. Sign in online, select your council and wait for the offline-ready message.
2. Turn off Wi-Fi/mobile data (or use the browser’s Offline network mode).
3. Register a clearly labelled demonstration tree with a photo. Confirm **Waiting to upload**.
4. Close/reopen the prepared app or reload it while offline; the tree remains visible. Add an inspection.
5. Restore connectivity and press **Sync now**. Both records should become **Synced**. Refresh a second device to see the shared tree.

Use an agreed demonstration location and label the record as a demonstration so it is not mistaken for a real survey.

### Offline verification

```sh
npm ci
npx playwright install chromium
python -m http.server 3001
# In another terminal:
node tests/browser/offline.cjs
node tests/browser/update.cjs
node tests/browser/quick-register.cjs
node tests/browser/community.cjs
```

The browser suite uses a simulated API and real IndexedDB/service workers to test offline reloads, photos, linked inspection upload order, lost acknowledgements, rejected-upload retention and retry. `update.cjs` checks the self-updating service worker: update notice after a deploy, Refresh, dismissal, old-cache clean-up, an update that breaks part-way through saving (the saved app must stay entirely the old version: each update is saved into a cache of its own and only then made live), and loading offline or during a server error. The policy suite also checks that hiding a tree hides its observation notes and photos. The PostgreSQL policy suite separately verifies the real upload RPC’s idempotency and condition ordering. Set `CHROMIUM_PATH` to use an installed Chromium binary.

## Reporting anywhere and finding your location

Public reports require no sign-in, staff approval or knowledge of the responsible council. Staff can also report outside their assigned councils. Select the report's state and district, or leave **Not sure**; the GPS/map pin, road and landmark remain the location evidence. Staff access requests separately ask for a full name and employing council/organisation.

**Use my location** on Tree explorer requests browser location permission, centres the map and shows the phone's accuracy radius. It then requests an editable district suggestion from OpenStreetMap's Nominatim reverse-geocoding service. This sends the selected coordinates to that service only after a location action; no continuous tracking is used. Lookups are serialised, spaced by at least 1.1 seconds per browser, and cached. The endpoint can be replaced via `reverseGeocodeUrl` in `static/config.js`; use a suitable provider/proxy for wider council rollout and comply with the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/). This pilot does not download district boundary polygons and cannot guarantee a district from GPS alone.

The bundled 166 state/district entries come from [DOSM's district population dataset](https://storage.dosm.gov.my/population/population_district.csv), retrieved 5 December 2026. They are available offline and are not council boundaries.

Reports linked to a registered tree automatically use that tree's authority. Unregistered/unknown-district reports go to an administrator's report inbox without a council assignment. The administrator opens the report and selects **Assign responsible council**. No district-to-council mappings are guessed; staff can read and act on assigned reports for their approved councils. Administrators can view all reports for routing.

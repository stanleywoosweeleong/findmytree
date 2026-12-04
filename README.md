# FindMyTree

**[Open the app on GitHub Pages](https://stanleywoosweeleong.github.io/findmytree/)**

GitHub Pages publishes `main` from the repository root. The root `index.html` opens `static/index.html`; relative assets work under `/findmytree/`. Pushes to `main` trigger GitHub’s built-in Pages publishing.

**GitHub Pages mode is a local pilot:** tree records, inspections and reports persist only in the current browser. No login is required, no reports are delivered to authorities, and devices do not share data. Use **Export backup** to download your records; clearing browser data removes the local copy. Photo capacity is limited by browser storage. Backup restoration is not yet provided in the UI.

The Python server mode below retains shared SQLite persistence and staff access checks. A shared multi-authority rollout needs a hosted backend; GitHub Pages cannot run Python. To test Pages mode locally, append `?mode=local` to the static app URL.

A mobile-friendly pilot for local authorities starting a tree inventory from zero. Register trees using phone GPS, a map pin, road/site and landmark; identify them on return visits using photographs. Automatically generated permanent IDs remain separate from coordinates.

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

## Pilot boundaries

This is a working pilot, not a public production deployment. Staff share one access key; it is held in browser session storage. All staff can access all districts. Tree records and inspection notes/photos are public, so do not enter personal or sensitive information in them. Public reports are staff-only. Use a controlled pilot dataset.

Before public rollout: add named staff accounts, authority-scoped permissions, audit logs, rate limits/spam controls, request timeouts and a production reverse proxy with HTTPS; establish photo retention/privacy practices and backups. The Python standard-library HTTP server is intended for the pilot, not internet production hosting. Large inventories will require pagination, separate photo storage and spatial indexes.

Address suggestions/reverse geocoding, official boundary-based routing, officer assignments, email alerts, report-to-tree relinking, public status lookup, offline sync and multi-sample GPS capture are not yet implemented. Administrative names are entered by staff, not verified against official boundaries. Unidentified public reports go to the shared inbox for review. A browser GPS accuracy estimate does not guarantee trunk-level accuracy. A replacement tree should be registered separately from a dead/removed tree.

## Verification

```sh
python -m unittest discover -s tests -v
node --check static/app.js
```

API tests use a temporary database and verify authorization, registration, persistent inspection history, unregistered public reporting, report triage and invalid inputs.

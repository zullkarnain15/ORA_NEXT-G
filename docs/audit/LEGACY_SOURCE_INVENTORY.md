# Legacy ORA Source Inventory

Audit date: 2026-12-22
Audit mode: local, read-only source inspection; no live services, Sheets, credentials, or production data accessed.

## Verified locations

| Component | Location | Evidence | Status |
|---|---|---|---|
| ORA Flutter / Android / Web-PWA | `legacy/ora_flutter` | `pubspec.yaml`; `lib/`; `android/`; `web/`; `test/` | FOUND |
| ORA Apps Script backend | `legacy/ora_apps_script/backend` | `Code.gs`, `appsscript.json`, Node regression tests | FOUND |
| ORA Admin Center | `legacy/ora_admin` | Vite/React app in `src/`; Apps Script in `backend-dev/`; contract docs | FOUND |
| STRAVA_SYNC | `legacy/strava_sync` | Python package, FastAPI API, SQLite store, scheduler, tests | FOUND |
| Strava scraper predecessor/snapshot | `legacy/ora_strava_scrapper` | Python source and `apps_script/strava_sync.gs` | FOUND |
| Strava scraper audit copy | `legacy/ora_strava_scrapper_audit` | Matching source/test layout; no Git history inspected beyond presence | FOUND |
| ORA Android native application as a separate repository | No separate root found | Android module exists inside `ora_flutter/android` | NOT FOUND AS SEPARATE REPO |
| Google Apps Script deployment | Not available locally | Source is present; deployment/runtime not queried | NOT VERIFIED |
| Google Sheets schemas/data | No live Sheet or sanitized export accessed | Header declarations are available in `Code.gs` and the legacy Admin `BACKEND_SHEET_MAP.md` | SCHEMA CODE FOUND; DATA NOT VERIFIED |

## Repository/index state

- The legacy Flutter/backend, Admin, and STRAVA_SYNC repositories each contain `.codegraph/` and were queried with CodeGraph.
- This repository was initialized with a local-only CodeGraph index. It has no indexed source languages because Sprint 0.1 contains documentation only.
- Legacy projects were not modified. Existing `.env.local`, runtime directories, browser profiles, build output, and dependency directories were excluded from inspection.

## Source-of-truth interpretation

The legacy Apps Script `Code.gs` is the primary behavioral source for participant authentication, activities, XP, quests, leaderboards, guilds, attendance, and Apps Script contracts. The legacy Flutter project is the client and local tracking implementation. The legacy Admin project adds an administrative UI/backend contract. STRAVA_SYNC is a separate scraper, queue, scheduler, and ORA delivery service.

## Missing evidence requiring user input or controlled access

- A sanitized export of each production-relevant Sheet, with secrets and personal data removed.
- The deployed Apps Script version/URL and deployment configuration, if different from local source.
- The current authoritative Flutter/Android release artifact and package/version mapping.
- A non-production Google Sheet or fixture set suitable for reconciliation tests.
- Physical Android and iOS devices for GPS, background, share, camera, and notification tests.


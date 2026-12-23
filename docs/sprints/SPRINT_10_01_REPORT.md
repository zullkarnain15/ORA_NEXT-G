# Sprint 10.1 — Admin Center Completion & Owner UAT Fixes

Date: 2026-12-23
Status: PARTIAL — owner-reported defects are fixed and the core management paths below are implemented; several broad management/export modules remain limited and are not claimed as complete.

## Implemented

- Participant lifecycle: search, status filtering, activate/deactivate/suspend/reactivate, session revocation, full NIK for SUPER_ADMIN/ADMIN, masked NIK for VIEWER, and synthetic bulk import with downloadable XLSX template, Examples, and Instructions sheets.
- Dedicated Guild Management with guild statistics, guild safe delete/deactivation, member listing, and Division create/list/activate/deactivate.
- Quest create, nine legacy quest types, Jakarta date ranges, activate/deactivate, and duplicate-as-inactive.
- Event edit, close/reopen, actual QR SVG preview, PNG download, and QR regeneration that invalidates the previous token.
- Activity date filtering and authorized invalidation with a mandatory audit reason.
- Attendance read endpoint and attendance reward master create path.
- Level upsert, typed configuration versioning, XP preview/adjustment with append-only ledger, atomic balance recalculation, and audit records.
- Strava mapping create, conflict checks, full authorized NIK visibility, and deactivate/reactivate.
- Admin Users create, role change, activate/deactivate, force session revocation, last-login display, reset-to-temporary-password, and first-login password change enforcement. The last active SUPER_ADMIN cannot be disabled or demoted.
- Audit search/pagination parameters and safe metadata visibility.
- Participant Run page no longer exposes manual distance/duration entry. Manual creation is available only through the permission-checked Admin Activities endpoint; participant `source_system=manual` requests are rejected server-side. GPS, offline queue/sync, activity history, attendance, and STRAVA_SYNC paths remain available.
- Participant Guild page now separates `MY GUILD`, `GLOBAL RANKING`, and `GUILD RANKING`. The API returns real member distance, guild-aware global entries, and all active-guild totals using the existing XP/stat aggregation.

## Datepicker and UI verification

Administrative date fields accept keyboard input in `DD/MM/YYYY`, retain a native calendar control, use 24-hour `HH:mm` time fields, validate start/end order, and emit Asia/Jakarta timestamps. Synthetic browser validation confirmed selected dates update the form value, QR preview renders, mobile navigation opens, NIK visibility is role-aware, and desktop/mobile layouts have no horizontal overflow. The participant Run/Guild browser check confirmed the requested card order, removed Log Activity form, three Guild tabs, and no mobile horizontal overflow. UI/UX Pro Max guidance was applied for responsive navigation, focus, touch targets, and overflow handling. The operating-system calendar popup itself remains a manual UAT check because headless browser automation cannot inspect that native popup.

## Verification

| Check | Result |
|---|---|
| Backend Ruff, format, compile | PASS |
| Focused backend rule tests | PASS — 9 tests |
| Backend integration tests | PASS — 19 tests; 1 Starlette/httpx deprecation warning |
| Frontend typecheck, lint, format | PASS |
| Frontend unit tests | PASS — 4 tests |
| Frontend production build | PASS |
| Synthetic Admin API coverage | PASS — NIK, XLSX template, guild/division, quest update/duplicate, QR, XP, attendance |
| Participant Run/Guild focused API and browser checks | PASS — manual participant activity denied, GPS activity retained, Admin Activity accepted, three Guild tabs, mobile overflow false |
| UI/UX Pro Max | Applied; rendered desktop/mobile checks recorded above |
| CodeGraph | Used before Admin and participant route/service/component changes |
| Context Mode | Doctor passed except existing update-available warning (2.2.17 → 2.2.24); not claimed clean |
| GitHub Actions | PASS — run `51268149443` (backend, security, frontend, integration, browser smoke, PWA browser) |
| VPS deployment | PASS — deployed once at commit `230dbaf5813a` after CI |

All tests use synthetic data. No credentials, real participant data, live STRAVA_SYNC delivery, or legacy repository writes were used.

## Remaining limitations

The following are not claimed as full Sprint 10.1 completion: dedicated Quest Progress/Claims views and exports; full Attendance Records correction/export UI and reward edit/deactivate UI; activity duplicate-review, reconciliation, and export UI; complete Strava unmapped-athlete/history views; full participant detail/history and bulk status/export UI; editable/delete configuration UI; report leaderboards, guild/date exports, and monthly/attendance breakdowns; audit actor/reason columns and a dedicated paginated UI; modal/drawer editing for all master data; and physical-device native datepicker/QR scanner acceptance. Live Strava delivery remains disabled.

## Deployment targets

- Participant: `https://lab-ora.web.id/login`
- Admin Center: `https://lab-ora.web.id/admin/`

Deployment verification: participant page, Admin Center, `/api/v1/health`, and `/api/v1/ready` returned HTTP 200. PostgreSQL schema readiness returned `ready`; the existing migration state remained ready after the normal remote backup (`ora-dev-20261223T064258Z.dump`). `ora-next-g-backend`, `nginx`, `postgresql@17-main`, `certbot.timer`, and `ora-next-g-backup.timer` were active. The deployed bundle contains the requested participant Run order, Guild tabs, Admin Add Activity path, and `DD/MM/YYYY` strings. The PWA service worker cache is versioned as `ora-shell-0329e9da22d6`. Original `/local-ora-assets/app.png`, mascot, guild, quest, run, and profile icons returned `200 image/png`. STRAVA_SYNC delivery remains disabled.

Ponytail FULL was applied with affected-callers inspection, focused tests, formatting/lint, build, browser screenshots, and secret-safe staged-file review. Skipped checks are limited to the remaining modules above and physical-device UAT; those are the residual risks.

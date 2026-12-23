# Sprint 10.1 — Admin Center Completion & Management

Date: 2026-12-23
Status: PARTIAL — participant lifecycle and date-entry improvements are implemented and verified; the remaining management modules are explicitly pending.

## Delivered

- Added participant status filtering and a permission-checked status selector for
  `ACTIVE`, `INACTIVE`, and `SUSPENDED` participants.
- Fixed the reported reactivation path. `ACTIVE -> INACTIVE -> ACTIVE` and
  `ACTIVE -> SUSPENDED -> ACTIVE` are available through the Admin Center.
- Deactivation now revokes active participant sessions. Reactivation preserves
  the existing PIN, identity, activities, XP, quest claims, attendance, and
  history.
- Expanded the quest form to the nine verified legacy quest types, target/unit,
  reward XP, daily/weekly/monthly period, and optional start/end dates.
- Replaced raw ISO event fields with user-friendly date/time controls. Dates can
  be typed as `DD/MM/YYYY` (also accepts `/`, `.`, `-`, or spaces between parts)
  and have a native calendar datepicker; event times use a 24-hour time picker.
  API payloads remain Jakarta (`+07:00`) timestamps.
- Added optional quest date fields to the existing FastAPI admin endpoint and
  exposed period/date values in the existing quest list.

## Verification

| Check | Result |
|---|---|
| Backend compile, Ruff check, and format check | PASS |
| Synthetic reactivation and login-after-reactivation API test | PASS |
| Backend test suite | PASS — 37 tests |
| Frontend typecheck, lint, and format check | PASS |
| Frontend unit tests | PASS — 4 tests |
| Frontend production build with authorized local assets | PASS |
| Admin visual render | PASS — synthetic Admin session rendered at 390px; quest and event forms show text date input, calendar picker, and no horizontal overflow |
| UI/UX Pro Max | Applied for date format, mobile input, labels, keyboard/focus, and touch-target review |
| CodeGraph | Used for Admin route/service/component discovery |
| Context Mode | Doctor previously passed with the existing update-available warning; not claimed clean |
| GitHub Actions | PASS — run `51254688384` (frontend, backend, security, integration, and PWA browser tests) |

All mutation checks use synthetic data. No credentials, real participant data,
live STRAVA_SYNC delivery, or legacy repository writes were used by this change
set.

## Outstanding Sprint 10.1 scope

The existing Admin Center still needs the remaining owner-approved modules
before Sprint 10.1 can be called complete: full guild/division CRUD and
assignment management, activity correction/export, quest progress and claims
tabs, level/XP configuration and append-only adjustments, event/attendance
records and reward administration, reporting filters/exports, system
configuration writes, native Admin User CRUD/first-login password flow, and a
responsive sidebar/drawer navigation structure. These are not represented as
completed in this report.

## Deployment and owner UAT

The focused changes were deployed once after CI passed. No schema migration was
needed. Deployment commit: `e4b30976c179`.

Post-deployment checks returned HTTP 200 for the participant page, Admin Center,
`/api/v1/health`, and `/api/v1/ready`. `ora-next-g-backend`, `nginx`,
`postgresql@17-main`, `certbot.timer`, and `ora-next-g-backup.timer` remained
active. The deployed Admin bundle contains the `DD/MM/YYYY` format and native
calendar picker. The established URLs are:

- Participant: `https://lab-ora.web.id/login`
- Admin Center: `https://lab-ora.web.id/admin/`

Ponytail FULL was applied by inspecting affected callers and running focused
validation. Skipped checks: physical-device Admin UAT and unrelated participant
regression suites. Remaining risk is that the legacy
Admin Center modules listed above are still incomplete and the owner has not
performed manual UAT.

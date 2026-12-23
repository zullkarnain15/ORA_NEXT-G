# Sprint 10 — Complete feature and visual parity

Date: 2026-12-23
Status: PARTIAL — implementation and automated verification complete; owner/device UAT remains.

## Delivered

- Restored the legacy ORA Flutter palette (`#0E2118`, `#09150F`, `#163828`,
  cream, gold, moss, orange, and legacy semantic tokens) in the shared frontend
  shell and PWA theme metadata.
- Preserved and verified the original authorized local pixel-art logo, Awan,
  navigation icons, and app icon. Private local assets remain ignored and are
  not redistributed through GitHub.
- Expanded Home, Quest, Run, Guild, and Profile with the existing backend data:
  adventure stamp, latest activity, quest summaries and period filters,
  foreground run controls, guild/global ranking scopes, RPG stats, and
  adventure log.
- Normalized verified legacy quest type aliases, configuration-driven XP and
  distance rules, and added transactional guild-distance progress across active
  guild members without changing the STRAVA_SYNC delivery boundary.
- Added a permission-checked, read-only Admin Center master-data view for
  levels, active application configuration, and attendance reward rules.

## Verification

| Check | Result |
|---|---|
| Backend unit/system regression | PASS — 37 tests |
| Backend API integration | PASS — 5 tests |
| Frontend unit tests | PASS — 4 tests |
| Frontend typecheck and lint | PASS |
| Frontend production build with local authorized assets | PASS |
| Playwright participant/prototype E2E | PASS — 12 tests across desktop and mobile |
| Visual screenshots | PASS — reviewed at Pixel 5/390 and Desktop Chrome/1440; no horizontal overflow |
| Context Mode doctor | PASS, with existing update-available warning (2.2.17 vs 2.2.24) |
| CI | Pending final push |

The local integration suite used the synthetic development database only. No
real participant records, credentials, STRAVA_SYNC live delivery, or legacy
repository writes were used.

## Deployment

Working URL: `https://lab-ora.web.id/`
Participant URL: `https://lab-ora.web.id/login`
Admin URL: `https://lab-ora.web.id/admin/`

Deployment, HTTPS, service readiness, Alembic revision, PWA asset/cache
verification, VPS resource measurements, and rollback results will be recorded
here immediately after the single Sprint 10 release deployment.

## Remaining owner UAT / risks

- Owner must visually approve the deployed six participant screens and Admin
  Center on the target devices.
- Physical background GPS, iOS share/shortcut behavior, and camera/QR behavior
  remain device-dependent acceptance checks; browser foreground GPS/manual
  fallback is implemented.
- Original asset publication/licensing permission remains restricted to the
  authorized private deployment path.
- STRAVA_SYNC remains a separate application with live delivery disabled.

Ponytail FULL, CodeGraph, Context Mode, and UI/UX Pro Max were applied. The
visual review used the approved legacy layout, pixel rendering, responsive
breakpoints, keyboard focus, and touch-target checks; no unrelated regression
suites or infrastructure changes were repeated.

# Sprint 10.1 — Consolidated Owner UAT Fixes

Date: 2026-12-23
Status: Targeted fixes complete; ready for owner UAT after the final deployment.

## Findings and fixes

- Guild is now the participant-facing concept. The legacy `Division` tables and
  foreign keys remain only for compatibility, while Admin Center no longer
  exposes separate Division management or participant Division input. Guild
  creation creates/uses its compatibility backing division
  (`backend/app/routes.py:737-780`, `backend/app/admin_services.py:515-560`).
- Event QR attendance now stores and displays the event-specific BASE XP rule,
  uses event-specific streak overrides before the global fallback, and exposes
  base/streak/bonus/total reward history. This prevents a global BASE rule from
  being awarded twice (`backend/app/services.py:650-760`,
  `backend/app/routes.py:1380-1510`).
- Quest administration now supports search, period/active/archive filters,
  archive/delete behavior, and archived records are excluded from participant
  progress. The participant quest claim refreshes `/auth/me`, fixing the owner
  report that claimed XP did not update the displayed XP/level
  (`backend/app/routes.py:1160-1310`, `frontend/src/Application.tsx:229-275`).
- STRAVA_SYNC now has a durable athlete directory and pending unmapped activity
  queue. Mapping by NIK reconciles pending activities through the existing
  idempotent activity/XP pipeline; the delivery token remains configuration
  gated and live delivery remains disabled
  (`backend/app/models.py:538-566`, `backend/app/integrations.py:70-315`,
  `backend/app/admin_services.py:1008-1175`).
- The Admin Center navigation now exposes only the two requested STRAVA tabs:
  ATHLETES and ACTIVITY HISTORY. The participant and athlete lists use fixed
  grid columns, tabular numerals, internal table overflow, and the blue/white
  Admin identity without changing the participant ORA visual baseline
  (`frontend/src/AdminApplication.tsx:876-1360`,
  `frontend/src/prototype/prototype.css:830-1040`).
- The shared admin date control keeps native calendar selection and accepts
  keyboard-friendly `DD/MM/YYYY` input with Asia/Jakarta timestamp conversion
  (`frontend/src/AdminApplication.tsx:176-270`).
- Migration `0004_owner_uat_consolidation` adds the durable Strava directory,
  pending queue, activity athlete ID, and quest archive flag transactionally
  (`backend/migrations/versions/0004_owner_uat_consolidation.py:1-95`).

## Verification

| Check | Result |
|---|---|
| Backend Ruff/format/compile | PASS |
| Backend integration tests | PASS — 20 passed, 19 deselected; one existing Starlette/httpx deprecation warning |
| XP claim and attendance idempotency | PASS — XP increased once; event BASE XP returned once |
| STRAVA directory/pending reconciliation | PASS — synthetic unmapped activity mapped by NIK and reconciled to SYNCED |
| Frontend typecheck/lint/format | PASS |
| Frontend unit tests | PASS — 4 passed |
| Admin responsive rendered UI | PASS — Playwright screenshots and no page overflow at 375, 390, 768, 1024, 1366, and 1440 px |
| CodeGraph | Used before locating Admin, Strava, quest, and participant call paths |
| Ponytail FULL | Applied: affected callers inspected, focused tests, build/lint, screenshots, and secret-safe staged-file review |
| UI/UX Pro Max | Applied responsive table, modal/focus, touch-target, and overflow guidance; screenshots inspected at mobile and desktop widths |
| Context Mode | Doctor passed except the existing update-available warning: 2.2.17 → 2.2.24; setup is not claimed clean |
| GitHub Actions | PASS — run `51276563123` (security, frontend, backend, integration, browser smoke, PWA browser) |

All test data is synthetic. No credentials, real participant data, legacy
repository writes, or live STRAVA_SYNC delivery were used.

## Deployment and UAT targets

- Participant: https://lab-ora.web.id/login
- Admin Center: https://lab-ora.web.id/admin/
- Deployed commit: `b71ef469e7e0` via `scripts/deploy-vps.ps1` after the CI gate.
- Remote backup: `ora-dev-20261223T073250Z.dump`.
- Migration: `0004_owner_uat_consolidation` applied successfully.
- Live checks: `/api/v1/health` and `/api/v1/ready` returned ready; HTTPS
  participant/admin pages returned 200; original app asset returned 200; all
  required services and timers are active.
- PWA cache: deployed service worker reports `ora-shell-9c1dacb6708b`.

The deployment must keep `STRAVA_SYNC` disabled, take the normal remote backup
before migration, and verify `ora-next-g-backend`, Nginx, PostgreSQL 17,
certbot renewal, and the backup timer. Do not import real participants.

## Remaining risks

- Native OS datepicker and QR camera permission still require manual device UAT;
  automated browser checks cover the rendered control and no-overflow behavior.
- The existing baseline still has broader reporting/export and bulk-management
  areas outside these targeted defects; they were not silently redesigned here.
- CI must be checked after this commit, and live STRAVA_SYNC delivery remains
  intentionally disabled.

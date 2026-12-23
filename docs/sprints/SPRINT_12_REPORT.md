# Sprint 12 — STRAVA_SYNC VPS Migration and Admin Integration

Date: 2026-12-23

Status: STAGED — ORA integration and VPS STRAVA_SYNC service are ready for owner
cutover review. Real Strava data, browser credentials, scheduler delivery, and
participant cutover remain disabled.

## Deployed endpoints and services

- Participant application: https://lab-ora.web.id/
- Admin Center: https://lab-ora.web.id/admin/
- ORA HTTPS/API health: PASS; Nginx, `ora-next-g-backend`, PostgreSQL 17, and
  `strava-sync` are active.
- Alembic revision: `0004_owner_uat_consolidation`.
- STRAVA_SYNC control API: loopback-only at `127.0.0.1:18000`; unauthenticated
  `/status` returns HTTP 401. No Nginx/public route or PostgreSQL exposure was
  added. Chromium CDP is not listening until a scrape starts.
- STRAVA_SYNC ORA delivery: `false`; scheduler: disabled; persistent VPS SQLite
  is an empty staging database (`scraping_history=0`, `activities=0`).

## Implemented

- Admin Center Sync Control tab with service/session/ORA/scheduler status,
  lookback selection, sync-now, pending/unmapped retry, scheduler controls, and
  role-gated server-side permissions.
- Backend proxy uses an API secret and never exposes the STRAVA_SYNC secret to
  the browser. SUPER_ADMIN can change the scheduler; ADMIN can sync/retry; VIEWER
  is read-only.
- STRAVA_SYNC remains a separate application. Added Ubuntu systemd hardening,
  loopback ports, restricted service user, VPS config examples, backup and
  restore scripts, and environment-driven Chromium path.
- Backup/restore verification: PASS on the empty staging SQLite database;
  restore stops the service, preserves `strava-sync` ownership, waits for health,
  and returned `STRAVA_BACKUP_RESTORE_OK`.
- Visual validation: Sync Control fixture screenshots reviewed at desktop
  1440px and mobile 390px; no control-panel horizontal overflow observed.
  UI/UX Pro Max guidance was applied for async feedback, responsive cards, and
  mobile overflow. The participant palette/layout was not changed.

## Actual VPS measurements

Measured while ORA and idle STRAVA_SYNC were active:

| Resource | Actual |
|---|---:|
| CPU | 2 vCPU |
| RAM | 2,063,224,832 total; 697,466,880 used; 1,365,757,952 available |
| Swap | 2,084,564,992 total; 1,609,728 used |
| Root storage | 52,721,041,408 total; 7,800,365,056 used; 42,649,329,664 available; 16% |
| STRAVA_SYNC memory | 44,728,320 current; 45,248,512 peak; 3 tasks |

These are idle/service measurements. Authenticated Chromium scrape peak usage is
not yet measured and is a cutover gate.

## Deployment, backup, restore, rollback

ORA deployment:

```powershell
.\scripts\deploy-vps.ps1 -SshAlias ora-lab-01
ssh ora-lab-01 'sudo /usr/local/sbin/ora-rollback'
```

STRAVA_SYNC service operations:

```bash
ssh ora-lab-01 'sudo systemctl status strava-sync.service'
ssh ora-lab-01 'sudo systemctl start strava-sync.service'
ssh ora-lab-01 'sudo bash /srv/strava-sync/current/scripts/backup_vps.sh'
ssh ora-lab-01 'sudo bash /srv/strava-sync/current/scripts/restore_vps.sh /var/backups/strava-sync/<timestamp>/strava_sync.sqlite3'
```

The existing ORA PostgreSQL backup/restore commands remain in
`docs/sprints/SPRINT_08_09_REPORT.md`. No real participant data was imported.

## Verification and commits

- ORA local: frontend typecheck, ESLint, Prettier, Vitest (4), production build,
  Ruff, and focused backend tests (22) PASS. Local full DB tests require a
  disposable `ORA_TEST_DATABASE_URL`; they were not falsely marked PASS.
- STRAVA_SYNC local: `139 passed, 2 skipped, 1 warning`.
- GitHub Actions ORA CI run `51308808687`: PASS for backend, frontend, security,
  PostgreSQL integration, browser smoke, and production PWA tests.
- ORA repository head: `2d54e2a`; deployed ORA release: `a4b2d1b` (the later
  commit is formatting-only).
- STRAVA_SYNC repository head: `89e06ef`; deployed runtime includes the
  `b20fd99` restore-health fix. Both repositories were pushed to `main`.

## Cutover blockers and risks

1. The authorized ROG Phone SQLite backup and persistent browser profile were
   not supplied to this workspace. The VPS database is intentionally empty
   staging, not a migration of participant or Strava records.
2. Owner must complete manual Strava/Google authentication in the persistent
   Chromium profile and explicitly approve production cutover. STRAVA_SYNC never
   handles passwords or OTPs.
3. Owner must provide/configure the private ORA ingestion token and approve
   enabling ORA delivery and the scheduler. No live delivery was activated.
4. Chromium is installed through Ubuntu's Snap package; authenticated scrape
   resource behavior still needs an observed peak before relying on the 2 GB VPS
   for production sync.
5. STRAVA_SYNC has no GitHub Actions workflow; its local test result is the
   applicable automated evidence for that separate repository.

Ponytail FULL, CodeGraph, Context Mode, and UI/UX Pro Max were applied. Context
Mode doctor retained its existing update-available warning; no unrelated audits
or Sprint 4 work were repeated.

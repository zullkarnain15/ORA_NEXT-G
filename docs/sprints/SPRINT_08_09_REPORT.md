# Sprint 8–9 — STRAVA_SYNC, Admin Center & VPS deployment

Date: 2026-12-23  
Status: PASS for owner UAT; live Strava delivery and real participant data remain disabled.

## Live deployment

- URL: [https://lab-ora.web.id/](https://lab-ora.web.id/)
- DNS resolves to the authorized VPS target; SSH alias `ora-lab-01` verified.
- Active services: `ora-next-g-backend`, `nginx`, `postgresql@17-main`, `ora-next-g-backup.timer`, `certbot.timer`, and `ssh`.
- Public listeners are SSH/HTTP/HTTPS only. FastAPI is bound to `127.0.0.1:8000`; PostgreSQL is not publicly exposed.
- `/`, `/admin/`, `/api/v1/health`, `/api/v1/ready`, `manifest.webmanifest`, and `sw.js` returned HTTP 200 over HTTPS.
- Alembic revision: `0002_admin_strava_boundaries`.
- HTTPS certificate and renewal timer remain active; Nginx reload is handled by the existing Certbot deploy hook.

## Implemented scope

- STRAVA_SYNC remains a separate ROG Phone application. Its delivery target is configurable between the legacy Apps Script adapter and the ORA_NEXT-G API (`STRAVA_SYNC_ORA_TARGET`), with bearer service authentication, bounded retries, stable batch idempotency, mapping, validation, `NEW`/`DUPLICATE`/`UNMAPPED`/`INVALID` reconciliation, and shared ORA XP/quest/level/streak/guild persistence.
- ORA_NEXT-G now has an ingestion boundary at `POST /api/v1/integrations/strava/activities`. VPS STRAVA ingestion is configured with a private test token but deliberately remains `ORA_STRAVA_INGESTION_ENABLED=false`; no live delivery is active.
- Admin Center is available at `/admin/` with server-side `SUPER_ADMIN`, `ADMIN`, and read-only `VIEWER` permission checks; dashboard, participant/status management, CSV/XLSX preview and commit, Strava mapping, activity monitoring, quest/reward configuration, events/QR management, and audit history are wired to FastAPI.
- Durable IndexedDB offline activity queue and QR camera scan were added with explicit manual-token fallback when `BarcodeDetector` or camera permission is unavailable.
- Approved ORA green/gold SNES pixel UI remains unchanged for participant screens; Admin Center uses the approved blue-accent operational treatment. A live Admin login screenshot was reviewed at desktop size.

## Resources measured on `ora-lab-01`

| Measurement | Actual |
|---|---:|
| CPU | 2 vCPU |
| RAM | 2,063,224,832 bytes total; 606,253,056 bytes used; 1,456,971,776 bytes available |
| Swap | 2,084,564,992 bytes total; 798,720 bytes used |
| Root storage | 52,721,041,408 bytes total; 6,537,760,768 bytes used; 43,911,933,952 bytes available; 13% |
| FastAPI service memory | 64,712,704 bytes current; 64,978,944 bytes peak |

Timezone is `Asia/Jakarta`. UFW is active with default incoming deny and only 22/tcp, 80/tcp, and 443/tcp allowed.

## Deployment, rollback, and database operations

```powershell
.\scripts\deploy-vps.ps1 -SshAlias ora-lab-01
```

The deployment packages the committed backend and local React build, verifies the artifact hash, creates a backup, applies Alembic migrations, restarts one FastAPI worker, performs a health check, and retains the previous release.

```bash
ssh ora-lab-01 'sudo /usr/local/sbin/ora-rollback'
ssh ora-lab-01 'sudo systemctl start ora-next-g-backup.service'
ssh ora-lab-01 'sudo find /var/backups/ora-next-g -maxdepth 1 -name "ora-dev-*.dump" -printf "%T@ %p\n" | sort -n | tail -1'
ssh ora-lab-01 'sudo /usr/local/sbin/ora-restore-check /var/backups/ora-next-g/<backup>.dump'
```

Backup and restore were executed successfully. The dump checksum was verified, restored into a temporary PostgreSQL database, and checked at revision `0002_admin_strava_boundaries`; the temporary database was removed by the restore helper.

Restricted pgAdmin 4 access uses an SSH tunnel and the private role `ora_next_g_readonly`:

```bash
ssh -N -L 127.0.0.1:55433:127.0.0.1:5432 ora-lab-01
```

Use host `127.0.0.1`, port `55433`, database `ora_next_g_dev`, and the read-only credentials stored locally outside Git in `tmp/ora-lab-vps-access.txt`. PostgreSQL remains local-only on the VPS.

Admin credentials are not seeded or published. Provision an owner-supplied credential out-of-band when needed:

```bash
sudo -n runuser -u ora-next-g -- bash -lc \
  'set -a; source /etc/ora-next-g/backend.env; set +a; \
   ORA_ADMIN_USERNAME="<owner-username>" ORA_ADMIN_PASSWORD="<owner-secret>" \
   ORA_ADMIN_ROLE=ADMIN /srv/ora-next-g/venv/bin/python \
   /srv/ora-next-g/current/backend/scripts/bootstrap_admin.py'
```

The bootstrap script reads `ORA_ADMIN_USERNAME`, `ORA_ADMIN_PASSWORD`, and optional `ORA_ADMIN_ROLE` from the protected environment and never prints the password.

## Verification

- Backend unit/lint: PASS — 19 unit tests; Ruff clean.
- PostgreSQL integration: PASS — 17 integration tests, including STRAVA idempotent replay and Admin role denial.
- Frontend: PASS — TypeScript, ESLint, Prettier, Vitest (4 tests), and production build.
- Browser: PASS — PWA suite 3 tests and full Playwright suite 12 tests.
- STRAVA_SYNC adapter: PASS — 3 tests, including bearer auth, ORA_NEXT-G snake_case contract conversion, and stable batch idempotency.
- Live HTTPS/PWA smoke: PASS — frontend, API health/readiness, manifest, service worker, and `/admin/`.
- GitHub Actions: PASS — ORA_NEXT-G CI run 25 for commit `78a2e8eb13ff15abe0b8ca64b662e5deba7de8cf`.
- Commits: ORA_NEXT-G `2c9337e` (implementation) and `78a2e8e` (restore revision fix); STRAVA_SYNC `342da45`.

## Remaining risks and boundaries

- STRAVA_SYNC delivery is not live and no real participant data was migrated. The ROG Phone deployment remains the operational scraper boundary until explicit owner approval.
- Admin login requires owner-provisioned credentials. The VPS contains no public/default admin credential.
- BarcodeDetector and browser camera behavior require physical-device UAT; manual QR token entry remains the safe fallback. Background GPS guarantees and push notifications remain outside this sprint's verified evidence.
- The 2 GB VPS has adequate measured headroom for the one-worker development deployment, but growth of PostgreSQL data, WAL, logs, and backups requires monitoring before real-data migration.

Ponytail FULL, CodeGraph, Context Mode, and UI/UX Pro Max were applied. Context Mode doctor passed operational checks with only its existing update-available warning. Skipped by authorization boundary: real participant migration, live Strava delivery, and production/legacy ORA changes.

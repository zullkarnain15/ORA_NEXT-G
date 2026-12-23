# Sprint 3C — VPS provisioning and initial development deployment

Date: 2026-12-23
Status: PASS — development deployment verified on `ora-lab-01`.

## Working URL

`https://lab-ora.web.id/`

The frontend, `/api/v1/health`, `/api/v1/ready`, `manifest.webmanifest`, and
`sw.js` returned HTTP 200 over HTTPS. The local production build and deployed
`index.html` have the same SHA-256: `d845db1ed12d6bc2105cc7799f69ccb328f34dbfa85c68a973c33ca20cd9a429`.
Private `local-ora-assets` were absent from the deployed build.

## Provisioning and security

- SSH alias `ora-lab-01` resolved to the configured domain target; SSH access
  was tested before and after changes.
- Ubuntu 24.04, PostgreSQL 17, Python 3.12, Nginx, Certbot, UFW, and the
  project Python virtual environment are present.
- Asia/Jakarta timezone and NTP synchronization are active.
- UFW is active with default deny incoming and only 22/tcp, 80/tcp, and
  443/tcp allowed.
- SSH keeps public-key access and disables root login, password login,
  keyboard-interactive login, X11 forwarding, and TCP forwarding. The
  reproducible drop-in is `infrastructure/ssh/01-ora-hardening.conf`.
- Package and security updates were applied with `apt-get update` and
  `apt-get upgrade`; no Ubuntu release upgrade was performed. Kernel meta
  packages held back by apt were not forced.

## Service and database status

Active and enabled: `ssh`, `postgresql@17-main`, `ora-next-g-backend`, `nginx`,
`certbot.timer`, and `ora-next-g-backup.timer`.

The app runs with one Uvicorn worker on `127.0.0.1:8000`. The dedicated
`ora-next-g` role can log in but is not superuser, cannot create databases, and
cannot create roles. The isolated database is `ora_next_g_dev`; no participant
or production data was used.

Migration verification succeeded:

```text
0001_initial_schema (head)
```

## Actual VPS resources

Measured after deployment on `VM-20-227-ubuntu`:

| Resource | Measurement |
|---|---:|
| CPU | 2 vCPU; load average 0.04 / 0.06 / 0.02 |
| RAM | 2,063,224,832 bytes total; 576,757,760 used; 1,486,467,072 available |
| Swap | 2,084,564,992 bytes total; 798,720 used |
| Root storage | 52,721,041,408 bytes total; 6,512,820,224 used; 43,936,874,496 available; 13% |
| FastAPI service | 52,637,696 bytes current; 52,908,032 bytes peak |

## Deployment and rollback

From a clean local checkout:

```powershell
.\scripts\deploy-vps.ps1 -SshAlias ora-lab-01
```

The script builds React locally, rejects private local assets, packages the
backend and `frontend/dist`, uploads a SHA-256 verified artifact, runs Alembic,
switches the atomic `current` symlink, restarts FastAPI, and performs a bounded
health check. A failed health check restores the previous release.

Manual restart and health check:

```bash
sudo systemctl restart ora-next-g-backend
curl --fail --retry 8 --retry-connrefused --retry-delay 1 \
  http://127.0.0.1:8000/api/v1/health
```

Rollback to the last known-good release:

```bash
sudo /usr/local/sbin/ora-rollback
```

The initial release has a rollback checkpoint at
`/srv/ora-next-g/releases/7eab4b0a7a77`. The rollback procedure was executed
against that checkpoint; the first test exposed an immediate-health-check race,
which was fixed with bounded retries and retested successfully.

## Backup and restore verification

```bash
sudo systemctl start ora-next-g-backup.service
latest=$(sudo find /var/backups/ora-next-g -maxdepth 1 -name 'ora-dev-*.dump' \
  -printf '%T@ %p\n' | sort -n | tail -1 | cut -d' ' -f2-)
sudo /usr/local/sbin/ora-restore-check "$latest"
```

The backup service succeeded and produced a 67,140-byte dump. SHA-256
verification, restore into a temporary database, and migration revision check
all succeeded with `RESTORE_CHECK_OK revision=0001_initial_schema`; the
temporary database was removed by the script trap.

## HTTPS and renewal

The Let’s Encrypt certificate for `lab-ora.web.id` is valid through
2027-03-22. `certbot.timer` is active and enabled, the renewal configuration
uses the webroot challenge, and the deploy hook
`/etc/letsencrypt/renewal-hooks/deploy/ora-next-g-nginx` reloads Nginx after a
successful renewal. A Certbot dry-run did not finish in the safe command
window; timer/configuration and live HTTPS were verified instead.

## Git and CI

- Baseline deployed: `7eab4b0a7a77`.
- Local frontend production build: PASS.
- Deployment shell scripts: `bash -n` PASS.
- Existing implementation CI: [GitHub Actions run 51022888822](https://github.com/zullkarnain15/ORA_NEXT-G/actions/runs/51022888822) SUCCESS.
- Sprint 3C push CI: [GitHub Actions run 51216435186](https://github.com/zullkarnain15/ORA_NEXT-G/actions/runs/51216435186) SUCCESS across frontend, backend, integration, and security.
- This report and sanitized deployment assets are committed and pushed in the
  Sprint 3C commit.

## Remaining risks

- Public redistribution rights for the original ORA images and exact legacy
  pixel font remain unresolved; only safe public fallbacks are deployed.
- Certbot dry-run completion remains unverified because the ACME test did not
  finish within the bounded command window.
- Kernel meta packages remain held back by apt and may require a planned reboot
  during a later maintenance window.
- The deployment contains synthetic schema-only data. No real participant data,
  ORA existing repository, or STRAVA_SYNC system was accessed or modified.

Ponytail FULL was used for the smallest complete deployment change, including
the rollback race fix and its verification. CodeGraph was used before source
inspection; Context Mode doctor passed operational checks with only an
update-available warning. No Sprint 4 work was started.

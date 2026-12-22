# VPS Provisioning Checklist

Design only. Do not execute until the owner approves provisioning. Commands must be run by an authorized operator with a rollback path and must never be copied into public reports with raw host output.

| Phase | Prerequisite | Action | Expected result | Risk | Rollback |
|---|---|---|---|---|---|
| 0. Reconfirm baseline | Approved change window; verified backup plan | Re-run read-only CPU/RAM/disk/service checks | 2 vCPU, ~2 GB RAM, 50 GB disk, enough headroom | Host may differ from assessment | Stop; no mutation |
| 1. Package security | Console/SSH recovery path; package-update approval | Apply approved Ubuntu security/package updates | Updates complete without breaking SSH | Reboot or dependency changes | Use console/recovery; restore previous release |
| 2. Timezone | Application date/time policy approved | Set timezone to `Asia/Jakarta` | `timedatectl` reports target timezone | Incorrect attendance/scheduler dates | Restore prior timezone and reconcile timestamps |
| 3. SSH hardening | Second tested admin access path | Confirm key-only auth, disable root/password login, restrict SSH policy | Existing key access remains; policy validated in a new session | Lockout | Use console or tested recovery account |
| 4. Firewall | Required ports and provider access confirmed | Allow only SSH management plus 80/443; enable default deny | Firewall status and remote access verified | Lockout or blocked certificate renewal | Revert firewall rules through console |
| 5. Service account | Deployment artifact and ownership plan | Create non-root application account and directories | App files are not owned by root; no shell unless needed | Permission errors | Remove only the new account/directories after review |
| 6. PostgreSQL | Backup/restore procedure approved | Install PostgreSQL, local-bind it, create least-privilege roles/database | Local health check succeeds; no public listener | Memory/disk pressure or bad auth | Remove new service only through approved rollback |
| 7. Python runtime | Backend artifact and lockfile | Create isolated virtual environment and install pinned dependencies | Reproducible import/health check | Dependency vulnerability or memory growth | Remove environment and revert artifact |
| 8. Nginx | DNS plan and certificate prerequisites | Install/configure static routes and `/api/` proxy | Config test passes; no public backend port | Misrouting or exposure | Restore previous Nginx config |
| 9. HTTPS | DNS A/AAAA points to approved host | Issue certificate and enforce HTTPS | Valid certificate and redirect | Failed challenge or renewal | Remove incomplete certificate config and retry after DNS fix |
| 10. Application release | Database backup and migration dry run | Deploy versioned frontend/backend, run migrations, start systemd service | Health, logs, auth, and read-only reconciliation pass | Data/migration regression | Stop new service, restore database, redeploy prior version |
| 11. Monitoring | Alert destinations approved | Add bounded health/resource checks and log rotation | Alerts fire without secrets in messages | Alert noise or disk growth | Disable new checks and retain logs for diagnosis |
| 12. Backup | Off-site storage and encryption key custody | Schedule encrypted dumps/checksums and test isolated restore | Restore is verified, not merely scheduled | False recovery confidence | Stop release until restore passes |

## Preflight gates

- DNS ownership and target address are confirmed.
- A second administrative recovery path is tested.
- A sanitized staging fixture and database backup exist.
- Secrets are available out-of-band and are not in GitHub Actions logs.
- Disk headroom remains above the 12 GB planning reserve.
- Memory baseline is measured after every service is added.

## Rollback principle

Every mutating phase must be independently reversible or must stop before the next phase. Never combine OS updates, database creation, firewall changes, and application release into one unreviewed command block.


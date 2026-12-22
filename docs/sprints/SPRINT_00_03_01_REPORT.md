# Sprint 0.3.1 Report — Authorized VPS Assessment

Date: 2026-12-22  
Status: PARTIAL

## Completed

- Verified non-interactive SSH access through the authorized alias using BatchMode.
- Confirmed remote user `ubuntu` and successful command execution on the intended VPS.
- Measured CPU, memory, swap, storage, OS, kernel, uptime, load, timezone, services, ports, updates, tools, logs, and privilege summary.
- Verified the advertised 2 vCPU, approximately 2 GB RAM, 50 GB storage, and Ubuntu 24.04 target within normal reporting variance.
- Updated infrastructure architecture, resource budget, security architecture, domain plan, and decision records with sanitized measured findings.
- Added the future provisioning checklist with prerequisites, expected results, risks, and rollback steps.
- Kept raw diagnostics, hostnames, addresses, fingerprints, SSH configuration, and credentials out of the public repository.
- Applied CodeGraph, Ponytail FULL, and Context Mode requirements.

## Measured findings

- 2 vCPU, x86_64, Intel Xeon-class CPU.
- 1,967 MB RAM total; 395 MB used; 1,571 MB available at assessment time.
- 1.9 GB swap configured; unused at assessment time.
- 50 GB ext4 root filesystem; 5.3 GB used; 42 GB available; 12% used.
- Ubuntu 24.04, kernel 6.8.0-138-generic.
- `Asia/Shanghai` timezone, differing from the planned `Asia/Jakarta`.
- SSH and unattended-upgrades active; Nginx, PostgreSQL, Docker, and Node.js absent.
- Python 3.12.3, Git 2.43.0, and systemd 255 available.
- 107 upgradeable packages reported; no updates were installed.
- UFW service enabled, but firewall rules were not inspected because root elevation was not approved.
- No HTTP/HTTPS listener observed; domain DNS returned `SERVFAIL` from the VPS and did not resolve locally.

## Restrictions respected

No package updates, installations, service restarts, firewall changes, SSH changes, DNS changes, database creation, deployment, or Strava operations were performed.

## Acceptance status

- Non-interactive SSH verified: PASS.
- VPS specifications and baseline measured: PASS.
- Existing services assessed: PASS.
- Domain status documented: PASS; DNS remains pending configuration.
- Provisioning checklist completed: PASS.
- Public repository security scan: PASS; no secrets, PII, absolute local paths, or raw diagnostics committed.
- CodeGraph/Ponytail/Context Mode status: PASS with the existing Context Mode update warning.
- Documentation committed, pushed, and working tree clean: PASS after the final commit gate.

## Why PARTIAL

Provisioning has not been approved, DNS is not configured, and firewall rules/root-only SSH settings remain unverified. No application capacity or load-test claim is made.

## Next steps requiring approval

1. Approve the provisioning plan and define a maintenance window.
2. Resolve DNS ownership/records and confirm the intended public address out-of-band.
3. Approve package updates, timezone configuration, SSH hardening, firewall policy, and service installation as separate controlled changes.


# Security Architecture

The GitHub repository is public. Production information must never be committed here.

## Controls

- SSH: key-only access, no shared passwords, restricted administrative users, no root login, and documented recovery access. Never place private keys or server addresses in this repository.
- Assessment finding: SSH key authentication worked non-interactively for the authorized `ubuntu` account. The account is sudo-capable; no privileged command was run. Confirm root-login and password-authentication settings during provisioning hardening.
- Network: expose only 80/443 as required; keep SSH restricted by provider/firewall policy; bind FastAPI and PostgreSQL to localhost/private sockets.
- Processes: run Nginx, FastAPI, and PostgreSQL with least privilege; application code must not run as root.
- Secrets: inject runtime secrets through a VPS secret mechanism or protected environment file outside Git; rotate on personnel or environment change.
- Authentication: rate-limit NIK/PIN and Admin login, use secure session cookies/tokens, audit failures, and separate participant/admin/sync credentials.
- Authorization: enforce server-side role and participant ownership checks; do not trust PWA route visibility.
- Data: encrypt backups, minimize logs, redact NIK/PIN/tokens/URLs, and never log request bodies containing credentials.
- CI: use GitHub Actions secrets, dependency scanning, secret scanning, pinned/reviewed actions, and least-privilege workflow permissions.
- Environments: isolate development, staging, and production credentials/databases; use sanitized fixtures only in public or shared workflows.
- Current host finding: UFW is enabled as a service, but firewall rules were not inspected because root elevation was not approved; the public firewall policy remains a provisioning gate.

## Public repository rules

Allowed: architecture, placeholders, schemas without rows, redacted contracts, and non-sensitive test fixtures. Prohibited: real endpoints, server IPs, credentials, API keys, private keys, participant/employee data, database exports, browser profiles, raw diagnostics, and deployment secrets.


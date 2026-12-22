# Sprint 0.5 — Architecture Finalization Report

Date: 2026-12-22
Status: PARTIAL — architecture is ready for owner review and synthetic implementation; migration and production gates remain open.

## Outcome

Sprint 0.1 through Sprint 0.4 evidence has been consolidated into a practical modular-monolith architecture. The selected planning stack is React/TypeScript/Vite/Tailwind with a PWA shell, FastAPI/Pydantic/SQLAlchemy/Alembic, PostgreSQL, Nginx, systemd, Let's Encrypt, GitHub Actions, Vitest, Pytest, and Playwright. The design deliberately excludes Redis, brokers, microservices, Docker, and browser automation until measured requirements justify them.

## Completed

- Final system, frontend, backend, API, environment, CI/CD, testing, roadmap, release-gate, and PWA capability documents created.
- ADR-003 records the proposed final application architecture: same-origin participant PWA and Admin Center behind Nginx, one FastAPI modular monolith, and one local PostgreSQL database.
- Sprint 0.4 database constraints, XP ledger, idempotency, offline sync, migration mappings, reconciliation, and resource plan remain the data foundation.
- DNS was independently checked against Sumopod authoritative nameservers, Google DNS, Cloudflare DNS, the local workstation, and the VPS comparison path. The A record is consistent, no AAAA record was found, and HTTP/HTTPS remain pending because web/TLS services have not been provisioned. See `SPRINT_00_03_02_REPORT.md`.
- PWA limitations are classified as confirmed browser capabilities, device-dependent gates, or unsupported assumptions; no native capability was silently removed.
- Resource-conscious deployment remains the default: native systemd services, local PostgreSQL, conservative worker counts, and no resident container/orchestration layer.

## Gate status

| Area | Status | Evidence or blocker |
|---|---|---|
| Architecture consolidation | PASS | Final architecture and ADR-003 |
| Stack selection | PASS with owner approval pending | `FINAL_TECH_STACK.md` |
| Database design readiness | PASS for synthetic implementation | Sprint 0.4 schema and integrity documents |
| DNS readiness | PASS | `SPRINT_00_03_02_REPORT.md` |
| Web/TLS readiness | PENDING | Nginx and certificate are not provisioned |
| Legacy migration readiness | PARTIAL | Sanitized export, volumes, identity, XP, and reconciliation evidence are missing |
| PWA device readiness | PARTIAL | Physical-device tests are still required |
| Production readiness | BLOCKED | Provisioning, backups, restore drill, security hardening, load evidence, and cutover approval remain open |
| Public repository safety | PASS | Tracked-file and history scan required again immediately before push |

## Owner decisions required

1. Approve ADR-003 and the finalized planning stack.
2. Approve the credential migration/reset policy without importing plaintext credentials.
3. Approve the sanitized export format, retention, reconciliation thresholds, and historical XP opening-balance policy.
4. Approve staging policy, RPO/RTO, backup destination, restore-drill ownership, and cutover authority.
5. Approve the physical-device test matrix and the fallback policy for background GPS and browser storage eviction.

## Restrictions observed

No application features were implemented, no package or database was installed, no VPS changes were made, no production data or live Strava operations were accessed, and no legacy source was modified.

## Tooling status

- CodeGraph: available and refreshed/status checked; the repository remains documentation-only, so no source graph nodes were generated.
- Context Mode: operational; doctor checks passed with only an available-update warning.
- Ponytail FULL: applied to the architecture/documentation review; no implementation debt scan was claimed for code that does not exist.

## Recommended next step

After owner review, begin Sprint 1 with repository scripts, minimal frontend/backend foundations, health/readiness endpoints, CI checks, migration scaffolding, and synthetic regression tests. Keep all live-data, VPS, and production gates closed until their listed evidence is approved.

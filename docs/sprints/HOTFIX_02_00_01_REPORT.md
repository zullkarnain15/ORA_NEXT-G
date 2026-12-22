# Hotfix 2.0.1 — Database Integrity & Final Verification

Date: 2026-12-22
Status: PARTIAL — concurrency, isolated local Playwright, regression, and security checks pass; full HTTP readiness recovery scenarios remain unverified.

## Verified baseline

- Sprint 2 implementation commit: `39a949a71cfbc07a191fb2a1e0d633fd87812e86`.
- GitHub Actions run `50997492504` passed backend, frontend, security, and integration jobs on that implementation commit. The integration job applied Alembic migrations, ran PostgreSQL integration tests, and ran Playwright in CI.
- Local PostgreSQL 17.10 is the isolated Sprint 2 cluster on port 55432. The installed PostgreSQL Windows service is separate and was not changed.
- Existing local integration coverage passed five tests for database connectivity/migration revision, foreign keys and checks, duplicate activity identity/idempotency, duplicate quest/attendance/XP/reward keys, rollback, and deterministic fixture repeatability.
- Hotfix regression run: 20 backend tests passed (5 unit/system, 5 existing PostgreSQL integration, 5 concurrent conflict tests, 5 readiness/configuration tests).
- Concurrent PostgreSQL tests used independent sessions/connections, a two-party barrier, bounded waits, and verified exactly one commit for activity, quest claim, attendance, reward, and XP keys. Failed attempts rolled back and follow-up connections remained usable.
- Local Playwright passed 6/6 on isolated ports 18000 (backend) and 15173 (frontend). Vite proxy and Playwright URLs use the same environment-configured ports; both services require free ports and Playwright owns their lifecycle. PID 22892 remained untouched.
- Frontend typecheck, lint, Prettier, Vitest (4), build, backend Ruff lint/format, compile, and Python dependency audit passed. npm audit reported zero vulnerabilities.
- The readiness implementation returns `not_configured`, `unavailable`, `schema_not_ready`, or `ready`, and `/api/v1/health` does not call the database.
- Legacy gameplay parity requirements are recorded in `AGENTS.md`; this hotfix does not implement gameplay behavior.

## Hotfix acceptance still open

- The endpoint readiness tests cover not-configured, invalid URL scheme, unavailable, schema-not-ready, ready, and liveness independence using deterministic state substitution. They do not yet exercise actual HTTP readiness recovery across a database outage/recovery or an actual missing/outdated migration database.
- PID 22892 on port 8000 remains unidentified and untouched. Local Playwright no longer uses it and passed using isolated ports.
- Actual PostgreSQL constraints were exercised for selected duplicate and invalid cases; a complete catalog-to-system-catalog constraint audit remains outstanding.
- Local `pip-audit` and npm audit passed. The hotfix commit's GitHub secret scan and full CI result remain pending.
- The CodeGraph index remains operational with the documented older-engine warning. No active writer was interrupted.

## Risks and deferred decisions

No production database, VPS, live participant data, Google Sheets, or legacy repository was accessed. No application features, authentication, XP calculations, quest evaluation, or reward distribution were added. CodeGraph engine refresh remains a safe-maintenance item.

## Tooling and brand

- Ponytail FULL applied to the bounded integrity-verification scope.
- Context Mode operational; its available-version warning remains.
- UI/UX Pro Max was not needed because this hotfix makes no visual change.
- Approved ORA brand identity remains unchanged.

## Next verification gate

Do not mark this hotfix PASS until real PostgreSQL readiness outage/recovery and missing/outdated-schema scenarios, security scanning, and CI on the hotfix implementation commit are observed. Sprint 3 remains gated on owner review.

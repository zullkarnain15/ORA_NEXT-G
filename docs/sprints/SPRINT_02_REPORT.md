# Sprint 2 — Backend & Database Foundation Report

Date: 2026-12-22
Status: IN PROGRESS — implementation and local PostgreSQL verification completed; final CI and security evidence will be recorded after the final push.

## Authorization and scope

This sprint used only an isolated local PostgreSQL cluster and synthetic data. No VPS, production database, live legacy source, Google Sheets, Strava, or actual participant data was accessed. No complete authentication, activity workflow, XP formula engine, quest evaluation, or production feature was implemented.

## Implemented

- SQLAlchemy 2.1.10 synchronous engine/session boundary with bounded pooling, connection timeout, rollback handling, and sanitized readiness reporting.
- Alembic 1.20.1 configuration and reviewed initial revision `0001_initial_schema`.
- 31 domain tables covering identity, organization, configuration, quests, activities, XP/rewards, events/attendance, administration, migration operations, and audit structures.
- PostgreSQL primary keys, foreign keys, uniqueness, check constraints, timestamp rules, indexes, and append-only ledger business keys.
- Deterministic artificial fixtures and Windows setup/migration/status/test/reset scripts.
- Readiness now distinguishes `not_configured`, `unavailable`, `schema_not_ready`, and `ready` without exposing database details.
- CI PostgreSQL 17 service configuration is prepared; existing frontend and security checks remain in place.

## Verified local environment

- PostgreSQL 17.10 on the disposable `127.0.0.1:55432` cluster.
- Python 3.12.10 in `backend/.venv312`.
- SQLAlchemy 2.1.10, psycopg 3.3.10, Alembic 1.20.1.
- Development and test databases are separate and owned by separate application roles.

## Local verification so far

| Check | Result |
|---|---|
| Alembic upgrade from empty database | PASS; revision `0001_initial_schema`; 32 tables including `alembic_version` |
| Alembic downgrade and re-upgrade | PASS on disposable migration database |
| PostgreSQL integration tests | PASS; 5 tests |
| Synthetic fixture load | PASS; repeatable deterministic load |
| Backend formatting/linting | PASS locally |
| Frontend visual change | Integration-only readiness text; no redesign; UI/UX Pro Max status-feedback guidance applied |
| CI | PENDING final pushed revision |

## Deferred schema and business decisions

Legacy credential hash compatibility, historical XP reconstruction, source volume/null-rate validation, exact retention, balance update locking service, authentication workflow, reward formulas, quest evaluation, and migration reconciliation policy remain deferred. They require owner-approved sanitized evidence and later sprint scope.

## Tooling and safety

- Ponytail FULL: applied; the implementation is limited to the requested persistence boundary, migration framework, fixtures, tests, scripts, readiness integration, and CI service.
- Context Mode: operational; version update warning remains (2.2.17 → 2.2.23).
- CodeGraph: used before backend/frontend edits; the documented older-engine warning remains, and no active writer was interrupted.
- UI/UX Pro Max: used for the readiness status-label change; the approved ORA brand, layout, and design system were preserved.
- Public repository scan: pending final staged/history scan after implementation.

## Sprint 3 readiness

Sprint 3 must wait until final CI, public security/privacy scanning, CodeGraph refresh/status, and working-tree cleanliness are verified. Production database setup and live migration remain unauthorized.

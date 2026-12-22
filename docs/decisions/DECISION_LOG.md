# Decision Log

## D-0001 — Use a monorepo

Status: proposed

The project will organize frontend, backend, database, infrastructure, migration, scripts, tests, and documentation in one repository to keep migration contracts and release changes together.

## D-0002 — Proposed stack is provisional

Status: open

React/TypeScript/Vite, Tailwind, FastAPI, PostgreSQL, PWA, Ubuntu, and Nginx are the starting proposal. Sprint 0 audit and resource validation must confirm or revise it.

## D-0003 — Preserve source behavior and history

Status: accepted principle

Migration must preserve business behavior and historical records. No destructive cleanup or silent reinterpretation of source data is allowed.

## Open decisions

- Source-system audit scope, owners, and access method.
- Canonical data model and identity matching strategy.
- Authentication and authorization model.
- Offline behavior and sync/conflict rules.
- VPS size, backup/restore, monitoring, and deployment strategy.
- CI provider and branch/release policy.
- Data import tooling, reconciliation thresholds, and rollback procedure.
- Licensing, privacy, retention, and operational requirements.


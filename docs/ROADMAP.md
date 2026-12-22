# Roadmap

The architecture and migration blueprint are finalized for planning purposes. No application implementation or production provisioning is included in Sprint 0.

## Sprint 0 — Discovery and initialization

- Initialize the repository and standards.
- Audit current Flutter, Apps Script, and Sheets behavior and data shape.
- Validate the proposed technology stack and VPS resource assumptions.
- Define migration mappings, invariants, rollback, and acceptance tests.

## Sprint 1 — Foundation

- Confirm architecture and environment boundaries.
- Scaffold the minimal frontend and backend foundations.
- Establish database migrations, health checks, CI checks, and test conventions.

The detailed implementation sequence is maintained in [IMPLEMENTATION_ROADMAP.md](architecture/IMPLEMENTATION_ROADMAP.md). It proceeds through authenticated slices, activity/offline synchronization, gamification, events, integrations, administration, migration rehearsal, hardening, and controlled cutover.

Sprint 1 foundation details and acceptance evidence are recorded in [SPRINT_01_REPORT.md](sprints/SPRINT_01_REPORT.md).

## Sprint 2 — Backend and database foundation

- Implement the PostgreSQL schema models and Alembic migration boundary.
- Verify constraints, idempotency protections, transaction rollback, and synthetic fixtures against real PostgreSQL.
- Keep authentication, business workflows, production data, and deployment deferred.

## Sprint 3 — Read-only migration slice

- Import a representative, sanitized dataset.
- Implement read-only participant and activity views.
- Compare results against the source system with reconciliation reports.

## Later sprints

- Add authenticated workflows, XP/level/quest behavior, attendance, rewards, administration, offline/PWA capabilities, and production migration in controlled slices.

Each sprint requires explicit acceptance criteria, regression coverage, and a documented rollback or recovery approach.

Release readiness is controlled by [RELEASE_GATES.md](architecture/RELEASE_GATES.md); unresolved data, credential, device, DNS/TLS, and recovery evidence blocks production cutover.


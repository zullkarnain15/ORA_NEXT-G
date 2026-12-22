# Implementation Roadmap

Each sprint has explicit exclusions; no production migration occurs before Sprint 11 approval.

| Sprint | Scope | Dependencies | Acceptance focus | Explicit exclusions |
|---|---|---|---|---|
| 1. Foundation | Monorepo scaffolds, CI, config, health, minimal systemd/deploy scripts | ADRs, synthetic fixtures | Builds/tests/health pass | Production provisioning |
| 2. Backend/database | SQLAlchemy models, Alembic, auth boundaries, migrations | Database blueprint | Constraints/migrations/pytest pass | Live data |
| 3. PWA foundation | Vite/React shell, tokens, routing, PWA update strategy | API envelope | Responsive shell/accessibility/build pass | Final visual polish |
| 4. Auth/participants | NIK/PIN-compatible flow, session, profile, membership reads | Credential decision | Rate limits, expiry, permission tests | Credential cutover |
| 5. Activities/offline | Activity model, IndexedDB queue, import, sync acknowledgments | Idempotency/API | Offline/retry/duplicate tests | Background GPS guarantee |
| 6. Gamification | XP ledger, balances, levels, quests, streaks, guild stats | Ledger rules | No duplicate rewards; fixture reconciliation | Historical replay |
| 7. Events/attendance | Events, QR, attendance, rewards | Event integrity rules | Duplicate check-in/reward and camera UAT | Production events |
| 8. STRAVA_SYNC | External ingestion adapter and reconciliation status | Contract approval | Contract fixtures, idempotent retries | Live scraping/delivery |
| 9. Admin Center | Admin routes, roles, mapping, audit/config | Authorization model | Permission/audit tests | Raw admin data |
| 10. Migration rehearsal | Sanitized export, import, quarantine, metrics | Approved export and XP policy | Zero unexplained differences in rehearsal | Final cutover |
| 11. Security/performance/UAT | Security scan, load tests, device tests, restore/rollback | Working application | Release gates pass | Unapproved scope |
| 12. Cutover | Final snapshot, freeze, migration, verification, routing | Owner sign-off | Reconciliation, health, rollback window | New features |

## Recommended first implementation sprint

Sprint 1: foundation and CI, with no production provisioning. It should establish a runnable local skeleton, test contracts, synthetic data fixtures, health/readiness, and migration/test conventions before domain feature work.

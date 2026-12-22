# ORA_NEXT-G Database Architecture

Status: Sprint 2 foundation implemented locally; production database and business workflows remain deferred.

## Authority and evidence

PostgreSQL is proposed as the canonical target after migration and cutover. The design is based on the legacy Apps Script header declarations, Flutter local stores, STRAVA_SYNC SQLite tables, Admin contracts, and the Sprint 0.2 audit. Live row counts, null rates, distributions, and deployed configuration values remain unresolved.

## Design principles

- Preserve NIK-based identity matching and historical records.
- Keep immutable source facts separate from derived summaries and current configuration.
- Enforce duplicate prevention structurally and transactionally.
- Use UTC instants for event timestamps; retain source timezone/date where calendar semantics matter.
- Keep public/API identifiers opaque where possible; never expose NIK in URLs or public leaderboard payloads.
- Use append-only ledgers for XP, rewards, adjustments, and audit events.
- Use explicit idempotency keys for retries, imports, and administrative mutations.
- Avoid speculative services, partitions, materialized views, Redis, and message brokers until measured requirements justify them.

## Domains

1. Identity/authentication: participants, credentials, participant sessions, roles, permissions, admin sessions.
2. Organization: divisions, guilds, membership history.
3. Activities: activities, GPS metadata, import batches, activity sources, sync attempts, duplicate relations.
4. Gamification: levels, quests, quest periods/progress, XP ledger, balances, streak facts, reward transactions.
5. Events: events, eligibility, attendance, QR validations, attendance reward rules.
6. Operations: configuration, audit events, integration jobs, migration batches, reconciliation exceptions.

## Proposed transaction boundaries

- Activity intake: validate, deduplicate, persist activity and ingestion record atomically; reward evaluation is a separate explicit transaction or outbox-like state, never an implicit duplicate-triggered side effect.
- XP/reward: insert immutable ledger entries with unique business keys, then update a balance projection in the same transaction.
- Attendance: validate event/QR/window/participant, insert one attendance record, and insert reward ledger entries atomically.
- Quest claim: lock or uniquely constrain the participant/quest period claim before inserting reward ledger entries.
- Migration: each batch is isolated and repeatable; invalid records are quarantined, never silently dropped.

## Proposed access boundaries

- Application runtime: read/write domain tables through a least-privilege role.
- Migration role: separate, time-limited role; no use by the normal application.
- Read-only reporting role: no credential, reward, or audit mutation access.
- Backup role: database-native backup permissions only; backup encryption keys remain outside PostgreSQL.
- Admin actions: server-side role checks and audit events; UI visibility is not authorization.

## Unresolved decisions

Exact RPO/RTO, credential-hash compatibility, historical ledger completeness, live data volumes, and whether User_Stats can be fully rebuilt remain owner-approved migration decisions.

## Implementation evidence

The local foundation is implemented in `backend/app/database.py`, `backend/app/models.py`, and Alembic revision `0001_initial_schema`. See `DATABASE_IMPLEMENTATION.md` and `DATABASE_DEVELOPMENT_GUIDE.md` for the runtime boundary and safe local commands. No production or legacy database was accessed.


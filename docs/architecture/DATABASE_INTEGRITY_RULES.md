# Database Integrity Rules

Structural constraints are proposed PostgreSQL guarantees. Application validation remains necessary for business policies and external contracts.

## Core constraints

- Every table has a non-null primary key; UUIDs are preferred for target identifiers.
- `participants.nik` is unique and immutable after import matching; NIK is not a public identifier.
- Every participant-scoped row has a foreign key to `participants` and uses `ON DELETE RESTRICT` for historical facts.
- Activity provider/source plus source activity ID is unique. A retry with the same idempotency key cannot create a second activity.
- Activity distance is non-negative numeric kilometers with a declared scale; duration is non-negative integer seconds; timestamps are `timestamptz`.
- One participant may have at most one attendance record per event: unique `(event_id, participant_id)`.
- One participant may have at most one quest claim per quest period: unique `(participant_id, quest_id, period_key)`.
- XP/reward ledger rows are append-only and have a unique business key; corrections are compensating entries, not updates/deletes.
- Admin adjustments require an idempotency key and an audit event in the same transaction.
- Migration imports use `(batch_id, source_entity, source_key)` uniqueness and quarantine invalid records.
- `activity_sync_attempts` status transitions are constrained to known states; terminal acknowledgments are required before marking a client queue item synced.

## Validation rules

- Active participant is required for reward-bearing activity/attendance operations.
- Quest periods must have valid bounds and an active definition; reward XP must be non-negative.
- Event end must not precede event start; QR validation requires event status/window and a token hash match.
- Level thresholds must be ordered and non-negative; exact legacy values require sanitized data.
- Activity source, source reference, and timestamp normalization are required before ingestion.
- NIK, PIN, session tokens, and raw credentials must not enter public URLs, logs, or audit metadata.

## Concurrency and transactions

- Use a transaction plus unique constraint for activity insert/dedup, quest claim, attendance, reward transaction, and admin adjustment.
- Lock the participant balance projection or use a serializable/row-locking update when applying XP ledger deltas.
- Use optimistic `config_version` checks for mutable configuration.
- Use idempotency-key lookup before external side effects; a retry returns the original outcome where retained.

## Retention

Historical activities, attendance, claims, rewards, ledger entries, audit records, and migration evidence are retained. Ephemeral sessions, import payloads, and raw images require explicit retention limits. Deletions must be policy-approved and never used to hide reconciliation failures.


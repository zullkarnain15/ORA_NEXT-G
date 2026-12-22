# Test Strategy

## Test layers

- Unit: domain rules, XP/level, quest/streak calculations, validators, idempotency keys, error mapping.
- Repository/integration: PostgreSQL constraints, transactions, migrations, lock/concurrency behavior, quarantine.
- Contract: legacy Apps Script compatibility, STRAVA_SYNC request/response, Admin roles and audit envelope.
- Frontend: component/accessibility tests, offline queue state machine, cache/update behavior.
- E2E: auth, activity submission/retry, quest claim, guild/leaderboard, QR attendance, Admin permissions.
- Device/UAT: GPS, lock screen, camera, Android share target, iOS sharing, installability, storage eviction, notifications if selected.
- Reconciliation: sanitized migration fixtures and deterministic metric comparisons.

## Security acceptance tests

Verify no secret/PII leakage in responses/logs, NIK absence from public URLs/leaderboards, rate limits on auth, authorization on every admin mutation, credential reset/hash policy, idempotent retries, duplicate reward prevention, audit redaction, backup restore, and rollback health checks.

## Performance

Use the existing 10/25/50 concurrent-user plan only after the application exists. Measure p95 latency, errors, CPU, RAM/swap, database waits, disk growth, and recovery. Do not claim capacity from architecture alone.

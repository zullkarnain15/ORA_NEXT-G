# Load Test Plan

No performance test has been run. The scenarios below are future tests, not capacity claims.

## Scenarios

| Scenario | Concurrent users | Focus |
|---|---:|---|
| Smoke | 10 | Basic PWA/API correctness, auth, read paths |
| Pilot | 25 | Mixed reads, activity submissions, quests, leaderboard reads |
| Stress | 50 | Saturation behavior, pool limits, rate limiting, recovery |

Use sanitized fixtures and a staging environment. Never run load tests against production or live Strava/Apps Script endpoints.

## Measures

- CPU utilization and load per vCPU.
- RSS, swap use, OOM events, and PostgreSQL memory behavior.
- p50/p95/p99 API latency by endpoint.
- Error, timeout, rate-limit, and retry rates.
- PostgreSQL connections, locks, slow queries, index usage, and transaction duration.
- Disk growth for data, WAL, logs, temp files, and backups.
- Recovery time after application, database, and network failure injection.

## Gates

Define numeric thresholds before execution. At minimum, reject a configuration that swaps during the pilot scenario, exhausts the 12 GB storage reserve, duplicates rewards, loses an idempotent activity, or leaves the API unhealthy after a restart. Capacity and upgrade decisions must be based on measured trends, not participant-count guesses.


# Database Resource Plan

## Measured host facts

The authorized VPS assessment measured 2 vCPU, 1,967 MB RAM, 1.9 GB unused swap, and a 50 GB ext4 root filesystem with 42 GB available before application provisioning. Nginx, PostgreSQL, Docker, and Node.js were absent. These are baseline facts, not workload capacity results.

## Initial PostgreSQL plan

- One local PostgreSQL instance; no replicas, distributed database, Redis, broker, partitioning, or materialized views initially.
- Bind locally/private socket; application role has only required schema permissions.
- Use a small connection pool sized for one FastAPI worker; exact pool size is a benchmark decision.
- Configure conservative shared buffers/work memory and monitor swap, locks, slow queries, and connection saturation.
- Index participant NIK, activity source identity, participant/time, quest claim key, attendance event/participant, ledger business key, sync status/next retry, and audit timestamp.
- Keep 12 GB storage reserve from the Sprint 0.3 50 GB plan; local backup staging is bounded and off-site backups are required.

## Growth and maintenance

Measure database size, WAL growth, table/index bloat, logs, backup size, and daily deltas after sanitized pilot data exists. Schedule vacuum/analyze through PostgreSQL defaults first; tune only from observations. Upgrade the VPS when memory pressure, swap, storage reserve, latency, or recovery time crosses approved thresholds—not by participant count alone.


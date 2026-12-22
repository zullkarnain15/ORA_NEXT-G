# Resource Budget

The storage ceiling is the verified **50 GB** target. Host baseline values below are measured; application allocations and growth values remain estimates.

## Measured baseline

| Resource | Measurement | Interpretation |
|---|---:|---|
| vCPU | 2 | Matches target |
| RAM | 1,967 MB total; 395 MB used; 1,571 MB available | Measured before application provisioning |
| Swap | 1.9 GB total; 0 used | Available emergency buffer; not a substitute for RAM |
| Root storage | 50 GB total; 5.3 GB used; 42 GB available | 12% used before application provisioning |
| Journald | Approximately 16 MB | Current baseline only |

The baseline is not a capacity test. It excludes FastAPI, PostgreSQL, Nginx, application data, and backups.

## Storage allocation

| Allocation | Budget | Type | Control |
|---|---:|---|---|
| Ubuntu base/system packages | 8 GB | Estimate; 5.3 GB is currently used overall | Keep packages minimal; remove unused caches through controlled maintenance |
| Nginx, Python runtime, application artifacts | 3 GB | Estimate | Keep build artifacts off-host where possible |
| PostgreSQL binaries, catalogs, WAL allowance | 5 GB | Estimate | Monitor WAL and vacuum; do not treat this as unlimited growth |
| ORA data and indexes | 8 GB | Assumption | Validate against sanitized row counts and growth rate |
| Application/system logs | 2 GB | Budget ceiling | journald/logrotate limits and alerting |
| Local backup staging | 10 GB | Budget ceiling | Keep only short retention; primary backups must be off-site |
| Temporary files and deployment staging | 2 GB | Budget ceiling | Clean after release; reject low-space deployments |
| Emergency free headroom | 12 GB | Safety reserve | Preserve for recovery, vacuum, migrations, and incident response |
| **Total** | **50 GB** | Planning total | Must remain within target disk |

The 12 GB free reserve is intentional. The host currently has approximately 42 GB free, leaving room for the planned stack, but a full 50 GB allocation is not a deployment target. If measured data growth threatens the reserve, upgrade or move backups before expanding application data.

## Memory planning after measurement

| Component | Planning range | Type |
|---|---:|---|
| Ubuntu baseline and system services | 395 MB measured at assessment; 250–450 MB planning range | Measured baseline plus estimate |
| Nginx | 20–80 MB | Estimate |
| FastAPI single worker | 150–350 MB | Estimate |
| PostgreSQL | 300–650 MB | Estimate |
| journald/monitoring/SSH/headroom | 250–450 MB | Estimate |
| **Remaining emergency headroom after services** | **Must be measured after installation** | Do not infer from the current baseline |

Do not add Redis, Celery, Elasticsearch, a second application worker, or browser automation without a measured memory case. Keep one FastAPI worker initially and cap PostgreSQL memory conservatively.

## CPU and concurrency

10, 25, and 50 concurrent-user scenarios are test scenarios, not capacity claims. The initial design uses one FastAPI worker and a bounded PostgreSQL pool. Capacity decisions must use the load-test plan and observed p95 latency, error rate, CPU saturation, memory pressure, and database wait time.


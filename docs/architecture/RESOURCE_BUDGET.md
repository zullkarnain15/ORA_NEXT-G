# Resource Budget

All figures below are planning estimates, not measurements. The storage ceiling is the corrected **50 GB** target.

## Storage allocation

| Allocation | Budget | Type | Control |
|---|---:|---|---|
| Ubuntu base/system packages | 8 GB | Estimate | Keep packages minimal; remove unused caches through controlled maintenance |
| Nginx, Python runtime, application artifacts | 3 GB | Estimate | Keep build artifacts off-host where possible |
| PostgreSQL binaries, catalogs, WAL allowance | 5 GB | Estimate | Monitor WAL and vacuum; do not treat this as unlimited growth |
| ORA data and indexes | 8 GB | Assumption | Validate against sanitized row counts and growth rate |
| Application/system logs | 2 GB | Budget ceiling | journald/logrotate limits and alerting |
| Local backup staging | 10 GB | Budget ceiling | Keep only short retention; primary backups must be off-site |
| Temporary files and deployment staging | 2 GB | Budget ceiling | Clean after release; reject low-space deployments |
| Emergency free headroom | 12 GB | Safety reserve | Preserve for recovery, vacuum, migrations, and incident response |
| **Total** | **50 GB** | Planning total | Must remain within target disk |

The 12 GB free reserve is intentional. A full 50 GB allocation is not a deployment target; it is the upper planning envelope. If measured data growth threatens the reserve, upgrade or move backups before expanding application data.

## Memory planning

| Component | Planning range | Type |
|---|---:|---|
| Ubuntu baseline and system services | 250–450 MB | Estimate |
| Nginx | 20–80 MB | Estimate |
| FastAPI single worker | 150–350 MB | Estimate |
| PostgreSQL | 300–650 MB | Estimate |
| journald/monitoring/SSH/headroom | 250–450 MB | Estimate |
| **Remaining emergency headroom** | **100–1,030 MB** | Derived range; must be measured |

Do not add Redis, Celery, Elasticsearch, a second application worker, or browser automation without a measured memory case.

## CPU and concurrency

10, 25, and 50 concurrent-user scenarios are test scenarios, not capacity claims. The initial design uses one FastAPI worker and a bounded PostgreSQL pool. Capacity decisions must use the load-test plan and observed p95 latency, error rate, CPU saturation, memory pressure, and database wait time.


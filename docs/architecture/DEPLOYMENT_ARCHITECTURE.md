# Deployment Architecture

## Proposed same-origin layout

```text
https://lab-ora.web.id/        -> Nginx -> static React/Vite PWA
https://lab-ora.web.id/admin/  -> Nginx -> static Admin Center build
https://lab-ora.web.id/api/    -> Nginx -> FastAPI on 127.0.0.1
                                      -> PostgreSQL on 127.0.0.1/socket
```

Nginx is the only intended public listener. FastAPI and PostgreSQL remain local-only. The PWA and Admin Center use same-origin API requests to reduce CORS and cookie complexity.

## Recommended pilot deployment

- Build frontend and Admin artifacts on Windows or GitHub Actions.
- Publish immutable build artifacts through a controlled deployment job.
- Run FastAPI as one non-root systemd service behind Nginx.
- Run PostgreSQL as a local systemd service with conservative memory settings.
- Use database migrations as an explicit release step.
- Keep STRAVA_SYNC outside the VPS during the pilot; it delivers through the reviewed contract only.

## systemd versus Docker Compose

| Option | Advantages | Costs | Pilot recommendation |
|---|---|---|---|
| Native systemd | Lowest resident overhead, Ubuntu-native logs/restarts, fewer layers | Host package/version management is manual | RECOMMENDED |
| Docker Compose | Reproducible packaging and clearer dependency boundaries | Docker daemon/storage overhead, another operational layer, more disk use | Defer unless measured need appears |

The recommendation is based on the measured 2 vCPU/1,967 MB RAM/50 GB host and simplicity objective, not a benchmark. Revisit after observing memory, disk, deployment frequency, and recovery behavior.

## Release flow

1. CI validates, tests, scans dependencies/secrets, and builds static artifacts.
2. Deployment takes a versioned artifact and database migration bundle.
3. A preflight checks disk headroom, migration compatibility, and database backup freshness.
4. Migration runs transactionally where possible, then services are restarted only through systemd.
5. Health checks verify `/api/health`, static assets, authentication rate limits, and database connectivity.
6. Release verification records version, migration result, latency, logs, and rollback decision outside the public repository.

No deployment or service restart is authorized by Sprint 0.3.


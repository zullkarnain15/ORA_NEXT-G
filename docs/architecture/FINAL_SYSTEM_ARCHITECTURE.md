# Final System Architecture

Status: implementation-ready design; production and migration gates remain open.

## Chosen shape

ORA_NEXT-G is a mobile-first PWA backed by a modular FastAPI monolith and one local PostgreSQL instance. Nginx is the only intended public edge. The participant PWA and Admin Center are static builds served from the same origin; `/api/` is proxied to FastAPI. STRAVA_SYNC remains external on ROG Phone 6/Termux during the pilot.

```text
Browser PWA / Admin Center
          |
          v
Nginx: /, /admin/, /api/
          |
          v
FastAPI modular monolith
  auth | participants | activities | gamification | events
  admin | integrations | configuration | audit
          |
          v
PostgreSQL (local-only)

STRAVA_SYNC (external Termux service) ---> versioned ingestion API
GitHub Actions ---> build, test, scan, deploy approved artifacts
```

## Boundaries

- Frontend owns presentation, local draft/queue state, and user feedback; it never owns reward truth.
- API owns authentication, authorization, validation, idempotency, transaction orchestration, and safe response shaping.
- Domain services own business rules; repositories own persistence; integration adapters own external contracts.
- PostgreSQL owns canonical historical facts, ledger entries, constraints, and migration evidence.
- Nginx owns TLS termination, static assets, routing, and request-size/security headers.

## Runtime dependencies

The initial runtime intentionally excludes Redis, message brokers, microservices, browser automation, and a persistent staging stack. Add only after measured requirements and an ADR.

## Ready versus gated

Ready for synthetic implementation: schema, module boundaries, API conventions, idempotency, XP ledger, offline state machine, and test strategy. Gated: credential compatibility, live mapping/data volumes, historical XP evidence, DNS/TLS provisioning, and production cutover approval.

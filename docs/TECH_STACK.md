# Finalized Planning Technology Stack

This is the selected stack for implementation planning. It remains subject to owner approval of ADR-003 and evidence from Sprint 1, but no alternative platform is authorized by this document.

| Layer | Proposed technology | Validation needed |
|---|---|---|
| Layer | Selected technology | Constraint |
| Frontend | React, TypeScript, Vite | Mobile-first PWA; keep bundle and runtime light |
| Styling | Tailwind CSS | Shared tokens/components; avoid unnecessary UI frameworks |
| Routing/state | Lightweight routing plus feature-local state | No global state library until measured need |
| Offline | IndexedDB and service worker | Queue only recoverable client state; server remains authoritative |
| Testing | Vitest, Testing Library, Playwright | Unit, contract, browser, and device-gate coverage |
| Backend | Python 3.12, FastAPI, Pydantic | Modular monolith with explicit boundaries |
| Persistence | SQLAlchemy, Alembic, PostgreSQL | Constraints, migrations, and transaction ownership |
| Backend testing | Pytest | Business-rule and integration regression coverage |
| Production | Ubuntu 24.04, Nginx, systemd, Let's Encrypt | Native deployment on the measured pilot VPS |
| Delivery | GitHub Actions and Git | Build, test, scan, and approved deployment workflow |

## Standards

Use typed interfaces at boundaries, explicit database constraints, idempotent migration jobs, structured logs, environment-based configuration, and tests for business invariants. Redis, message brokers, microservices, Docker, and browser automation are excluded from the initial design unless a measured requirement and ADR justify them.

## Environment separation

Development uses local or disposable services and non-production data. Production credentials, databases, exports, and infrastructure remain inaccessible from normal local workflows and are never committed.


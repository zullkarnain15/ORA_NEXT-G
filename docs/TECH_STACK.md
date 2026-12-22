# Proposed Technology Stack

| Layer | Proposed technology | Validation needed |
|---|---|---|
| Frontend | React, TypeScript, Vite | Bundle size, mobile UX, offline/PWA needs |
| Styling | Tailwind CSS | Maintainability and build size |
| Backend | Python, FastAPI | API shape, validation, deployment footprint |
| Database | PostgreSQL | Data model, constraints, backup/restore, VPS capacity |
| Platform | Progressive Web App | Installability, caching, offline boundaries |
| Production OS | Ubuntu | VPS image, patching, operations |
| Reverse proxy | Nginx | TLS, routing, static asset serving |
| Version control | Git | Branching and review workflow |
| Repository | Monorepo | Ownership, scripts, CI boundaries |

## Standards

Use typed interfaces at boundaries, explicit database constraints, idempotent migration jobs, structured logs, environment-based configuration, and tests for business invariants. Keep dependencies and services to the minimum needed for the validated design.

## Environment separation

Development uses local or disposable services and non-production data. Production credentials, databases, exports, and infrastructure remain inaccessible from normal local workflows and are never committed.


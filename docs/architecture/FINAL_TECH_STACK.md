# Final Technology Stack

Status: selected for implementation, with dependency versions to be pinned during Sprint 1.

| Layer | Selection | Why | Gate |
|---|---|---|---|
| Frontend | React + TypeScript + Vite | Existing Admin precedent; typed mobile-first build | Bundle and device validation |
| Styling | Tailwind CSS plus project tokens | Fast responsive iteration and centralized tokens | Keep generated CSS/build small |
| Routing | Lightweight React routing | Required page transitions without a state framework | Confirm chosen package during scaffold |
| Browser persistence | IndexedDB | Durable offline queue/drafts | Quota/eviction device tests |
| PWA | Manifest + service worker | Installability, share target, cache/update control | HTTPS and device tests |
| Frontend tests | Vitest + Testing Library; Playwright for browser E2E | Fast unit/contract checks plus critical flows | Browser CI availability |
| Backend | Python 3.12-compatible + FastAPI | Matches verified VPS runtime and existing service style | Lock dependency versions |
| Validation | Pydantic | Typed request/response boundary validation | API contract fixtures |
| Persistence | SQLAlchemy + Alembic + PostgreSQL | Transactions, constraints, migrations | Synthetic migration rehearsal |
| Backend tests | Pytest | Unit, integration, migration, and regression coverage | CI database service |
| Edge/runtime | Ubuntu 24.04, Nginx, native systemd | Measured 2 vCPU/2 GB pilot, low overhead | Provisioning approval |
| HTTPS | Let’s Encrypt | Standard automated certificates | DNS and Nginx readiness |
| CI/CD | GitHub Actions | Public repository with protected secrets and repeatable builds | Owner branch/release policy |

No additional state-management library, Redis, broker, microservice, container layer, or browser scraper is selected.

## Permanent visual system

The frontend styling system is fixed to the owner-approved ORA_NEXT-G identity: SNES 16-bit pixel art, retro RPG adventure, classic RPG gamification, and pixel-sprite animation. The centralized token palette is maintained in `design-system/ora_next-g/MASTER.md` and must use the eight ORA colors: `#E52521`, `#049CD8`, `#43B047`, `#FBD000`, `#E87D2B`, `#8B4513`, `#FFF4D6`, and `#202020`. UI/UX Pro Max guidance, screenshot review, accessibility, and mobile-first validation are mandatory for frontend work.

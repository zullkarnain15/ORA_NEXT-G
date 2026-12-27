# ORA_NEXT-G

OTO Runners Adventure — Next Generation.

ORA_NEXT-G is a mobile-first Progressive Web App migration of the existing ORA ecosystem. The finalized planning architecture uses React and TypeScript with Vite, Tailwind CSS, FastAPI, PostgreSQL, and a Linux/Nginx production deployment.

Sprint 0 architecture and migration planning are complete. Sprint 1 established the application foundation; Sprint 2 establishes the local PostgreSQL/SQLAlchemy/Alembic foundation using synthetic data only. Production provisioning, live migration, and business workflows remain deferred.

See [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md), [docs/architecture/FINAL_SYSTEM_ARCHITECTURE.md](docs/architecture/FINAL_SYSTEM_ARCHITECTURE.md), [docs/architecture/IMPLEMENTATION_ROADMAP.md](docs/architecture/IMPLEMENTATION_ROADMAP.md), and [docs/sprints/SPRINT_00_05_REPORT.md](docs/sprints/SPRINT_00_05_REPORT.md).

## Sprint 1 local foundation

Prerequisites: Git, Node.js/npm, and Python 3.12. The setup script explicitly creates `backend/.venv312` with `py -3.12`; it does not use or alter the Python 3.14 installation.

```powershell
.\scripts\setup-dev.ps1
.\scripts\start-all.ps1
```

For a phone on the same Wi-Fi network, bind the local services to the LAN interface:

```powershell
.\scripts\start-all.ps1 -BindHost 0.0.0.0
```

Open `http://127.0.0.1:5173`. The backend is available at `http://127.0.0.1:8000`; API endpoints are `/api/v1/health`, `/api/v1/ready`, and `/api/v1/version`. Stop only project-managed services with `.\scripts\stop-dev.ps1`.

Run regression checks with `.\scripts\test.ps1` and build the frontend with `.\scripts\build-frontend.ps1`. The Sprint 1 screen is a temporary developer connectivity check, not the final participant UI.

The permanent visual identity is documented in [design-system/ora_next-g/MASTER.md](design-system/ora_next-g/MASTER.md): SNES 16-bit pixel art, retro RPG adventure, original ORA branding, classic RPG gamification, and accessible mobile-first PWA interaction. Do not change this identity or redesign unrelated screens without owner approval.

## Sprint 2 local database foundation

After the Python environment is installed, create the isolated disposable PostgreSQL cluster and apply the schema:

```powershell
.\scripts\setup-local-db.ps1
.\scripts\migrate.ps1 -Command upgrade
.\scripts\load-synthetic-fixtures.ps1
.\scripts\run-db-tests.ps1
```

See [docs/architecture/DATABASE_DEVELOPMENT_GUIDE.md](docs/architecture/DATABASE_DEVELOPMENT_GUIDE.md) for safe reset and status commands. No production connection string or actual participant data belongs in this repository.


## Sprint 3B visual PWA foundation

The owner-approved Sprint 3A prototype remains available in development mode. From the project root in PowerShell:

```powershell
.\scripts\start-prototype.ps1
```

This prepares ignored local ORA assets, reuses a verified project-owned Vite process if present, opens `http://127.0.0.1:15173/prototype/login`, and supports Vite HMR. Use the VS Code task **ORA_NEXT-G: Run Prototype** or `.\scripts\stop-prototype.ps1` to stop only the verified project process. The prototype needs no FastAPI or PostgreSQL.

The production build starts at `/login` and contains six pending-state screen foundations. Participant sign-in, GPS, activity, quest, and rewards remain unavailable until their approved sprints. `npm run build --prefix frontend` generates the service worker and manifest; `npm run test:e2e:pwa --prefix frontend` tests the served production build on port 15174. Original ORA assets remain local only; public CI uses synthetic placeholders. See [PWA_IMPLEMENTATION.md](docs/architecture/PWA_IMPLEMENTATION.md) and [APPROVED_VISUAL_BASELINE.md](docs/design/APPROVED_VISUAL_BASELINE.md).

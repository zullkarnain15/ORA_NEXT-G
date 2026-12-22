# ORA_NEXT-G

OTO Runners Adventure — Next Generation.

ORA_NEXT-G is a mobile-first Progressive Web App migration of the existing ORA ecosystem. The finalized planning architecture uses React and TypeScript with Vite, Tailwind CSS, FastAPI, PostgreSQL, and a Linux/Nginx production deployment.

Sprint 0 architecture and migration planning are complete. The repository contains documentation and audit evidence only; application features, database creation, framework scaffolding, and production provisioning have not started. Sprint 1 is the recommended implementation entry point, subject to owner approval of ADR-003 and the open release gates.

See [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md), [docs/architecture/FINAL_SYSTEM_ARCHITECTURE.md](docs/architecture/FINAL_SYSTEM_ARCHITECTURE.md), [docs/architecture/IMPLEMENTATION_ROADMAP.md](docs/architecture/IMPLEMENTATION_ROADMAP.md), and [docs/sprints/SPRINT_00_05_REPORT.md](docs/sprints/SPRINT_00_05_REPORT.md).

## Sprint 1 local foundation

Prerequisites: Git, Node.js/npm, and Python 3.12. The current development machine has Python 3.14.6; use Python 3.12 for the target-compatible environment when available. Until then, the isolated local venv may be used for foundation checks with the documented compatibility caveat.

```powershell
.\scripts\setup-dev.ps1
.\scripts\start-all.ps1
```

Open `http://127.0.0.1:5173`. The backend is available at `http://127.0.0.1:8000`; API endpoints are `/api/v1/health`, `/api/v1/ready`, and `/api/v1/version`. Stop only project-managed services with `.\scripts\stop-dev.ps1`.

Run regression checks with `.\scripts\test.ps1` and build the frontend with `.\scripts\build-frontend.ps1`. The Sprint 1 screen is a temporary developer connectivity check, not the final participant UI.

The permanent visual identity is documented in [design-system/ora_next-g/MASTER.md](design-system/ora_next-g/MASTER.md): SNES 16-bit pixel art, retro RPG adventure, original ORA branding, classic RPG gamification, and accessible mobile-first PWA interaction. Do not change this identity or redesign unrelated screens without owner approval.


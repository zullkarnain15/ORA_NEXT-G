# Sprint 1 — Application Foundation & CI Report

Date: 2026-12-22
Status: PARTIAL — local foundation is implemented and verified; GitHub CI and clean Python 3.12 validation remain pending, and the dependency audit reports unresolved development-tool vulnerabilities.

## Authorization

The project owner approved ADR-003 for local application development, dependency installation, application scaffolding, automated testing, and GitHub CI configuration. The approval excludes VPS changes, production deployment, database provisioning, credential migration, live-data operations, and legacy source modification. This approval is recorded in `docs/decisions/ADR_003_APPLICATION_ARCHITECTURE.md` and D-0010 in `DECISION_LOG.md`.

## Implemented

- Runnable FastAPI foundation with configuration, environment handling, correlation IDs, sanitized logging, response envelopes, 404/validation/unhandled-error handling, and `/api/v1/health`, `/api/v1/ready`, and `/api/v1/version`.
- Readiness honestly reports application readiness while PostgreSQL remains `not_configured`.
- React/TypeScript/Vite foundation with strict TypeScript, Tailwind CSS, routing foundation, API client, real connectivity states, retry behavior, and production build.
- Temporary developer connectivity screen only; participant dashboard, navigation, branding system, quests, activities, and Admin Center were not implemented.
- Windows PowerShell setup/start/stop/test/build scripts with PID-scoped process management.
- Version-controlled Nginx and systemd templates marked example-only and not activated.
- GitHub Actions workflow for backend, frontend, integration, and security checks. Production deployment is not included.
- UI/UX Pro Max design guidance was applied to the temporary screen: mobile-first hierarchy, visible focus, reduced motion, SVG icons, and 44px touch targets. The permanent ORA brand identity was approved after Sprint 1 and is now authoritative in `design-system/ora_next-g/MASTER.md`; the temporary foundation screen was intentionally not redesigned by the later identity-documentation change.

## Dependency versions

- Git 2.55.0.windows.3
- Node.js v24.18.1; npm 11.16.0
- Local Python 3.14.6; Python 3.12 is the declared target but is not installed on this workstation.
- Backend: FastAPI 0.115.6, Pydantic Settings 2.7.1, Uvicorn 0.34.0, HTTPX 0.28.1, Pytest 8.3.4, Ruff 0.9.2.
- Frontend: React 19.3.1, Vite 8.4.5, TypeScript 5.7.2, Tailwind CSS 4.3.5, Vitest 2.1.8, Playwright 1.52.0, ESLint 9.17.0.

Exact frontend resolution is recorded in `frontend/package-lock.json`; backend pins are in `backend/requirements.lock`.

## Local commands

```powershell
.\scripts\setup-dev.ps1
.\scripts\start-all.ps1
.\scripts\test.ps1
.\scripts\build-frontend.ps1
.\scripts\stop-dev.ps1
```

URLs: frontend `http://127.0.0.1:5173`; backend `http://127.0.0.1:8000`; API endpoints `/api/v1/health`, `/api/v1/ready`, and `/api/v1/version`.

## Verification results

| Check | Result | Evidence |
|---|---|---|
| Backend lint | PASS | Ruff check: all checks passed |
| Backend tests | PASS | 5 tests passed; 14 dependency deprecation warnings |
| Frontend typecheck | PASS | `tsc --noEmit` |
| Frontend lint | PASS | ESLint |
| Frontend formatting | PASS | Prettier |
| Frontend tests | PASS | 4 tests passed |
| Frontend production build | PASS | Vite build completed |
| Real API connectivity | PASS | FastAPI served health/readiness/version locally |
| Desktop rendered review | PASS | Chromium: live status, no console errors, no horizontal overflow; screenshot inspected |
| Mobile rendered review | PASS | Pixel 5 viewport: no horizontal overflow, 48px retry button; screenshot inspected |
| Failure/retry behavior | PASS | Chromium API-failure route showed unavailable state and retry preserved the failure state |
| Playwright test runner | BLOCKED | Windows runner hung before test output; direct Playwright Chromium checks completed instead |
| CodeGraph | PARTIAL | 20 source files, 139 nodes, 193 edges discoverable; full re-index was blocked by live writer PID 25964, existing index reports up to date |
| Context Mode | PASS with warning | Doctor checks pass; D1 reports update available from 2.2.17 to 2.2.23 |
| Ponytail FULL | APPLIED | Smallest complete foundation; no speculative ORA business modules added |
| UI/UX Pro Max | APPLIED | Design system generated/persisted and rendered screenshots reviewed |

## Security validation

The staged/public scan found no private keys, provider tokens, JWTs, credential assignments, email addresses, SSH aliases, production IPs, participant data, or database exports. Localhost references are development-only. The scan covered the working tree and all six reachable commits.

`npm audit --audit-level=high` reports 18 vulnerabilities in development tooling/transitive packages (2 low, 9 moderate, 4 high, 3 critical). `pip-audit` is not installed locally. `npm audit fix` could not complete because npm 11 rejected an optional platform package on Windows. These are unresolved and keep the sprint from PASS; no `--force` upgrade was applied without compatibility validation.

## Known limitations and next actions

- Install and validate Python 3.12 before claiming target-runtime parity. Recommended Windows setup: install the official Python 3.12 x64 release, confirm `py -3.12 --version`, recreate `backend/.venv`, and rerun `scripts/setup-dev.ps1` and `scripts/test.ps1`.
- Diagnose the Windows Playwright runner hang and rerun the configured desktop/mobile suite; direct Chromium validation is evidence but not a substitute for the configured suite.
- Resolve or explicitly accept the npm development-tool vulnerabilities, install `pip-audit`, and rerun both dependency audits.
- Confirm GitHub Actions results after push; CI is configured but has not been observed in this sprint.
- Sprint 2 should begin with the first approved domain slice only after these foundation gates are reviewed; no business features were started.

## Scope exclusions respected

No PostgreSQL installation, database provisioning, production deployment, VPS/DNS/TLS changes, authentication business logic, participant/activity/XP/quest/attendance functionality, Strava delivery, Admin Center, production data access, or legacy source modification was performed.

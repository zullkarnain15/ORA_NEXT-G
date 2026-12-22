# Hotfix 2.0.1 — Database Integrity & Final Verification

Date: 2026-12-22
Status: PARTIAL — local implementation and regression checks pass; GitHub Actions for the updated commit is pending.

## Changes

- Playwright now forwards the resolved test ports to the Vite web server. Uvicorn, Playwright `baseURL`, Vite's API proxy, and both test environment variables consistently use backend port `18000` and frontend port `15173` on Windows and Linux.
- Added real HTTP readiness checks using disposable PostgreSQL schemas for a missing migration table and an outdated migration revision.
- Added an HTTP outage/recovery check using an unavailable local PostgreSQL endpoint followed by the healthy disposable test database. Both requests use the same running FastAPI application instance; no application restart occurs.

## Local verification

- Backend: 23 passed total — 10 unit/system tests and 13 PostgreSQL integration tests. The integration suite includes five concurrent duplicate-key cases and the three new HTTP readiness scenarios.
- Frontend unit tests: 4 passed.
- Playwright: 6 passed across Chromium desktop and mobile projects. Coverage includes live backend connectivity, backend unavailable/retry, and mobile overflow.
- Frontend typecheck, ESLint, Prettier, and production build: passed.
- Backend Python compilation, Ruff lint, and Ruff format check: passed.
- `npm audit`: 0 vulnerabilities. `pip-audit` against `backend/requirements.lock`: no known vulnerabilities.
- Isolated test ports `18000` and `15173` were free before the run; Playwright launched and cleaned up only its own services. PID `22892` and port `8000` were not touched.

## CI and remaining verification

- Prior run `50999527822` failed in Browser smoke tests because Vite attempted the normal development backend port `8000` while Uvicorn used `18000`.
- First corrected run `51001679286` passed backend, frontend, and security, but PostgreSQL integration exposed that libpq interprets port `0` as its default port. The outage fixture now obtains a free ephemeral port from the OS and targets it after releasing the probe socket.
- The fix is ready for commit and push. The updated implementation commit SHA and its GitHub Actions run/conclusion will be recorded here after the actual run completes.
- Final status remains PARTIAL until the updated commit's GitHub Actions jobs are observed successful.

## Risks and notes

- No production systems, VPS, legacy repositories, live participant data, gameplay rules, or UI layouts were changed.
- The local outage check makes the configured test engine unavailable and then restores a healthy disposable database engine; it verifies HTTP recovery without restarting FastAPI.
- Local tests emit a Starlette deprecation warning about `httpx` compatibility. It did not fail tests and is outside this hotfix's requested behavior.
- Context Mode is operational with a version-available warning (2.2.17; 2.2.23 available). CodeGraph is operational with an older-engine warning. No upgrade or index lock intervention was needed.
- UI/UX Pro Max was not applied because the frontend change only fixes Playwright/Vite test configuration; no visual code or layout changed.

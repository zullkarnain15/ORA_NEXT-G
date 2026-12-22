# Hotfix 1.0.1 — Foundation Stabilization & CI Remediation Report

Date: 2026-12-22
Status: PARTIAL pending final GitHub Actions verification.

## Root-cause remediation

| Original blocker | Root cause | Remediation | Verification |
|---|---|---|---|
| Python 3.14 used locally | Python 3.12 was absent; scripts used `py -3` | Installed Python 3.12.10 side-by-side; created `backend/.venv312`; scripts select `py -3.12` explicitly | 5 backend tests, compile, Ruff lint/format passed |
| Playwright runner appeared to hang | Wrong backend working directory, Windows-only launcher, reused ports, missing bounded lifecycle settings, and stale browser version after package update | Corrected platform-aware server command, path, timeouts, one worker, fresh CI servers, deterministic retry fixture, and installed Chromium 1260 | 6/6 tests passed in 3 consecutive runs: exit codes 0,0,0 |
| npm audit had 18 findings | Outdated direct dev tools and vulnerable nested Vitest/Vite chain | Updated Playwright, ESLint, TypeScript ESLint, jsdom, Vitest; regenerated lockfile | `npm audit`: 0 vulnerabilities; `npm ci`, typecheck, lint, format, tests, build passed |
| pip-audit unavailable | Scanner was not installed | Installed isolated `pip-audit 2.10.1` environment under ignored `.tools/` | `pip-audit -r backend/requirements.lock`: no known vulnerabilities |
| CI results failed/unverified | Backend pytest ran from repository root; old lock had unsupported optional platform package; Gitleaks Action now requires a commercial license | CI uses `backend` working directory; fresh lock; Playwright config is cross-platform; TruffleHog OSS performs license-free secret scanning; audit steps fail honestly | Final run pending after push |
| CodeGraph writer warning | PID 25964 is an active CodeGraph MCP writer in fallback mode | Preserved active lock; ran `codegraph sync`; did not terminate or delete it | 20 files, 141 nodes, 195 edges; index current; older-engine warning remains |

## Runtime and dependencies

- Python 3.12.10 installed at user scope; Python 3.14.6 preserved as the launcher default.
- Project environment: `backend/.venv312`.
- FastAPI 0.168.4, Starlette 1.11.2, Pytest 9.0.3, Ruff 0.9.2.
- Playwright 1.66.1, Vitest 5.1.2, Vite 8.4.5, React 19.3.1.
- Python 3.12 is used for Windows setup, backend scripts, and CI.

## Regression results

- Backend: 5 tests passed; compilation, Ruff lint, and Ruff format passed.
- Frontend: 4 Vitest tests passed; TypeScript, ESLint, Prettier, and Vite build passed.
- Browser: 6 tests passed per run across Chromium desktop and Pixel 5 mobile; three consecutive runs passed with exit codes `0,0,0`.
- Browser coverage includes real connectivity, unavailable/retry/recovery, console errors, mobile rendering, desktop rendering, and horizontal overflow.
- Development scripts: setup passed; start-all passed; duplicate start detected existing services; health returned real API data; controlled stop closed the managed frontend without terminating the existing unmanaged backend.

## CI evidence

Previous failures were observed in runs `50984805904` and `50983637554`:

- Frontend failed `npm ci` on an old lockfile optional-platform package.
- Backend failed because tests ran from the repository root and could not import `app`.

The corrected workflow has been pushed for a new run. Run ID, commit SHA, URL, job statuses, and conclusion will be added here after the final run is observed. Until then, CI is not PASS.

## Brand and scope

The approved D-0011 brand identity and `design-system/ora_next-g/MASTER.md` were preserved. No UI redesign, business feature, database, VPS, production, legacy-source, DNS, or TLS work was performed. UI/UX Pro Max was not needed for visual changes; no frontend visual changes were made.

## Tooling

- Context Mode: operational; D1 version update warning remains.
- Ponytail FULL: applied; changes are limited to runtime, test, dependency, script, CI, and evidence defects.
- CodeGraph: operational with active writer lock preserved; older-engine/framework warnings remain.
- UI/UX Pro Max: no visual change was made, so no new design-system or screenshot review was required.

## Sprint 2 readiness

Do not begin Sprint 2 until the corrected GitHub Actions workflow completes successfully against the final pushed commit and the remaining CodeGraph engine warning is accepted or refreshed safely.

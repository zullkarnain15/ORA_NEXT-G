# Hotfix 1.0.1 — Foundation Stabilization & CI Remediation Report

Date: 2026-12-22
Status: PARTIAL — foundation, security, regression, and CI verification passed; CodeGraph older-engine refresh remains pending safe maintenance.

## Root-cause remediation

| Original blocker | Root cause | Remediation | Verification |
|---|---|---|---|
| Python 3.14 used locally | Python 3.12 was absent; scripts used `py -3` | Installed Python 3.12.10 side-by-side; created `backend/.venv312`; scripts select `py -3.12` explicitly | 5 backend tests, compile, Ruff lint/format passed |
| Playwright runner appeared to hang | Wrong backend working directory, Windows-only launcher, reused ports, missing bounded lifecycle settings, and stale browser version after package update | Corrected platform-aware server command, path, timeouts, one worker, fresh CI servers, deterministic retry fixture, and installed Chromium 1260 | 6/6 tests passed in 3 consecutive runs: exit codes 0,0,0 |
| npm audit had 18 findings | Outdated direct dev tools and vulnerable nested Vitest/Vite chain | Updated Playwright, ESLint, TypeScript ESLint, jsdom, Vitest; regenerated lockfile | `npm audit`: 0 vulnerabilities; `npm ci`, typecheck, lint, format, tests, build passed |
| pip-audit unavailable | Scanner was not installed | Installed isolated `pip-audit 2.10.1` environment under ignored `.tools/` | `pip-audit -r backend/requirements.lock`: no known vulnerabilities |
| CI results failed/unverified | Backend pytest ran from repository root; old lock had unsupported optional platform package; Gitleaks Action now requires a commercial license | CI uses `backend` working directory; fresh lock; Playwright config is cross-platform; TruffleHog OSS performs license-free secret scanning; audit steps fail honestly | Run `50990808747` passed all jobs |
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

The corrected workflow was verified by run `50990808747` against commit `ec42c115a7162424c9f11298e5de90adb0a330ea`:

- URL: https://github.com/zullkarnain15/ORA_NEXT-G/actions/runs/50990808747
- Conclusion: `success`
- `frontend`: passed — npm ci, typecheck, lint, format check, unit tests, production build.
- `backend`: passed — Python 3.12 setup, dependency install, compilation, Ruff lint/format, pytest.
- `security`: passed — TruffleHog secret scan, pip-audit, npm audit.
- `integration`: passed — service startup and Playwright browser smoke tests.
- GitHub reported Node.js 20 deprecation annotations for existing checkout/setup actions; these are warnings, not failed checks.

## Brand and scope

The approved D-0011 brand identity and `design-system/ora_next-g/MASTER.md` were preserved. No UI redesign, business feature, database, VPS, production, legacy-source, DNS, or TLS work was performed. UI/UX Pro Max was not needed for visual changes; no frontend visual changes were made.

## Tooling

- Context Mode: operational; D1 version update warning remains.
- Ponytail FULL: applied; changes are limited to runtime, test, dependency, script, CI, and evidence defects.
- CodeGraph: operational with active writer lock preserved; older-engine/framework warnings remain.
- UI/UX Pro Max: no visual change was made, so no new design-system or screenshot review was required.

## Sprint 2 readiness

Do not begin Sprint 2 until the remaining CodeGraph engine warning is accepted or refreshed safely. The workflow itself is green on the verified hotfix code.

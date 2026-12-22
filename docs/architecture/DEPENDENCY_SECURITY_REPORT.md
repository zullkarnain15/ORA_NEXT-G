# Dependency Security Report — Hotfix 1.0.1

Date: 2026-12-22

## Scope and method

Audits were run against the actual locked files, not only the installed workstation state:

- `frontend/package-lock.json` with `npm audit --audit-level=high`.
- `backend/requirements.lock` with isolated `pip-audit 2.10.1` under Python 3.12.

No production dependencies, credentials, production data, or live services were accessed.

## npm remediation

| Audit point | Result |
|---|---:|
| Before remediation | 18 vulnerabilities: 2 low, 9 moderate, 4 high, 3 critical |
| After compatible updates | 0 vulnerabilities |

The original findings were development-tool chains, not application runtime packages:

| Affected package(s) | Original version | Severity | Dependency path | Action |
|---|---:|---|---|---|
| `@playwright/test` / `playwright` | 1.52.0 | High | Direct browser test dependency | Updated to 1.66.1; installed matching Chromium |
| `eslint`, `@eslint/plugin-kit` | 9.17.0 / transitive | Low | Direct lint tooling | Updated ESLint to 9.39.5 |
| `@typescript-eslint/*`, `minimatch` | 8.19.1 / transitive | Moderate | Direct lint tooling | Updated parser/plugin to 8.77.0 |
| `jsdom`, `parse5` | 25.0.1 / transitive | High | Direct Vitest test environment | Updated jsdom to 31.3.0 |
| `vitest`, `@vitest/mocker`, `vite-node`, `tinypool`, `esbuild`, nested Vite | 2.1.8 / transitive | Moderate/critical | Direct test runner dependency | Updated Vitest to 5.1.2; regression/build passed |

The initial `npm audit fix` was not used because npm 11 hit an unsupported optional-platform package on Windows. Explicit compatible versions were selected from the audit’s fix recommendations, installed through normal `npm install`, and then verified with `npm ci`, tests, lint, typecheck, formatting, build, and browser tests. No `--force` remediation was used.

The remaining npm exposure is zero according to the post-remediation audit. The tools are development-only; the application runtime dependencies remained unchanged.

## Python remediation

| Audit point | Result |
|---|---:|
| Before remediation | 16 findings affecting `pytest 8.3.4` and `starlette 0.41.3` |
| After compatible updates | No known vulnerabilities |

Actions:

- FastAPI `0.115.6` -> `0.168.4`, which resolves to Starlette `1.11.2`.
- Pytest `8.3.4` -> `9.0.3`.
- Pinned changes recorded in `backend/requirements.lock` and `backend/pyproject.toml`.
- Isolated Python 3.12 audit environment used; `pip-audit 2.10.1` completed successfully.
- Python 3.12 backend regression, Ruff checks, and compilation passed after the update.

## Residual risk

Dependency advisories can change after this report. CI now fails on npm and pip audit failures rather than treating unavailable or failed scanners as success. The GitHub Actions result for the final hotfix commit is recorded in `HOTFIX_01_00_01_REPORT.md` after the run completes.

# Sprint 4–7 — Core ORA Implementation Report

Date: 2026-12-23
Status: PASS — local development implementation complete; no VPS or real participant data was touched.

## Delivered

- NIK/PIN authentication with scrypt PIN verification, HttpOnly session cookie,
  30-day configurable session expiry, logout/revocation, active-account checks,
  login rate limiting, nickname normalization/uniqueness, and profile editing.
- Activity history and submission for `manual`, `gps`, and `offline` sources,
  ISO-8601/time/measure validation, source/idempotency duplicate protection,
  activity XP, and a future `STRAVA_SYNC` rejection boundary.
- Legacy quest progress for distance, run count, total runs, run days, single
  run, duration, XP, streak, attendance, and guild-distance states. Quest claims
  and XP/reward transactions are protected by database business keys.
- Event QR check-in with active window validation, duplicate prevention, base
  attendance reward, count-for-streak event handling, and frontend check-in form.
- Real React integration for Login, Home, Quest, Run, Guild, and Profile using
  the approved green/gold SNES pixel layout. Placeholder participant panels were
  removed. The PWA shell and offline status remain available; activity sync is
  intentionally limited to the future offline/STRAVA boundary.

## Legacy parity evidence

The implementation was checked against the read-only legacy source:

- Login, PIN, active status, session and nickname rules:
  `D:\ORA-Development\ORA\backend\Code.gs:1457-1626` and `4287-4291`.
- Activity validation, duplicate source/id, acceptance and rollback behavior:
  `D:\ORA-Development\ORA\backend\Code.gs:1628-1747`.
- XP-per-kilometer and level threshold formulas:
  `D:\ORA-Development\ORA\backend\Code.gs:3591-3644`.
- Quest types, periods, progress, minimum valid run and XP recalculation:
  `D:\ORA-Development\ORA\backend\Code.gs:2994-3124`.
- Quest claim locking and reward rollback behavior:
  `D:\ORA-Development\ORA\backend\Code.gs:2255-2347`.
- QR attendance windows, duplicate checks, streak and reward rules:
  `D:\ORA-Development\ORA\backend\Code.gs:1756-1845`, `2628-2645`,
  `2793-2879`.
- Guild/leaderboard scope, metrics and tie-break ordering:
  `D:\ORA-Development\ORA\backend\Code.gs:2122-2217`.

No new gameplay formula, XP multiplier, reward value, or participant data was
introduced. Synthetic fixture credentials are local-only and ignored by Git.

## Acceptance and verification

| Check | Result |
|---|---|
| Backend rules/security tests | PASS — 19 tests |
| PostgreSQL migration and integration tests | PASS — 15 tests; `0001_initial_schema` |
| API login/profile/activity idempotency | PASS |
| Quest claim duplicate reward protection | PASS |
| QR attendance duplicate reward protection | PASS |
| Frontend TypeScript, ESLint, Prettier, production build | PASS |
| Frontend Vitest | PASS — 4 tests |
| Playwright browser suite | PASS — 12 tests |
| PWA shell/offline/update suite | PASS — 3 tests |
| VPS/production changes | NOT RUN by scope |
| STRAVA_SYNC delivery | NOT ACTIVATED by scope |

UI/UX Pro Max was applied for the accessible login form, keyboard-focus error
feedback, touch sizing, responsive screenshots, reduced-motion preservation,
and reuse of the approved ORA visual baseline. The existing design system was
preserved; no brand redesign was made. No dedicated UI/UX search result was
available for the offline-sync query, so the repository's existing PWA shell
pattern was retained and the sync boundary remains explicit.

## Local commands

```powershell
# Run all non-database checks
.\scripts\test.ps1

# Start the isolated local PostgreSQL 17 development/test databases
.\scripts\setup-local-db.ps1

# Apply migrations and run PostgreSQL integration tests
.\scripts\run-db-tests.ps1

# Run the application locally
cd backend
.\.venv312\Scripts\python.exe -m uvicorn app.main:app --reload
cd ..\frontend
npm run dev
```

Synthetic local login for development only:

```text
NIK: SYNTHETIC-PARTICIPANT-001
PIN: 1234
```

## CI, commit and risks

Local CI-equivalent checks are green. GitHub Actions run
[51223881345](https://github.com/zullkarnain15/ORA_NEXT-G/actions/runs/51223881345)
finished `success` for commit
`3f3772289dec17a36291545f3d70bbcb232df55d`. The staged-file secret scan and
`git diff --check` both passed before commit.

Remaining risks are limited to: exact device GPS behavior and a durable offline
queue require later acceptance on target mobile browsers; real legacy
credential-format compatibility remains unverified because only synthetic
credentials were used; QR camera scanning is represented by the secure token
endpoint/form and is not activated as a camera integration; and public rights
for original ORA assets remain governed by the prior Sprint 3C risk register.

Ponytail FULL was used for the smallest complete implementation and targeted
caller/test inspection. CodeGraph was used before repository and legacy source
inspection. Context Mode was operational with its existing update-available
warning. Skipped: VPS deployment, real data migration, STRAVA_SYNC delivery, and
repeat of completed Sprint 3B/3C audits.

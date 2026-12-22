# API Architecture

## Conventions

- Base path: `/api/v1/`; same-origin in production.
- JSON success: `{ ok: true, data, requestId, serverTime }`.
- JSON failure: `{ ok: false, error: { code, message, details? }, requestId, serverTime }`.
- Validate all input with Pydantic; reject unknown/invalid units and impossible dates.
- Use opaque IDs in public responses; NIK is never a URL or public leaderboard key.
- Paginated collections use bounded `page/pageSize` or `limit/offset` with stable ordering and page metadata.
- Mutating/retryable operations accept `Idempotency-Key`; server retains result for the configured window.

## Initial resource groups

`/auth`, `/participants`, `/activities`, `/quests`, `/gamification`, `/leaderboards`, `/guilds`, `/events`, `/attendance`, `/admin`, `/integrations/strava`, `/config`, `/health`, and `/ready`.

Do not create one endpoint per internal function. Prefer resource/command endpoints with explicit transaction semantics.

## Security and operations

Authentication endpoints are rate-limited and audited without credentials. Admin routes require server-side role/permission checks. Activity, quest claim, attendance, reward adjustment, and integration routes require idempotency and transaction boundaries. `/health` must be cheap; `/ready` may check the database but must not expose connection details.

The existing Apps Script and Admin/STRAVA_SYNC adapters remain compatibility contracts until synthetic fixtures prove the new API equivalent.

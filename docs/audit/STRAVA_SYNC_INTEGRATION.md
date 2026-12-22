# STRAVA_SYNC Integration

## Components

The legacy STRAVA_SYNC project is a Python/FastAPI local service with browser automation, a scheduler, SQLite persistence, queue/recovery state, and an Apps Script ORA adapter. The legacy Strava scraper project is an earlier/parallel Python and Apps Script implementation and should be treated as historical evidence until a canonical version is chosen.

## Data flow

1. A local browser session is checked or established by `strava_sync/auth.py`; source comments state that credentials, cookies, and MFA are not read or stored by the service (`auth.py:41-53`).
2. Scraped activities are persisted and deduplicated by `processing.py:11-45`, with activity IDs and duplicate relations stored in SQLite.
3. Queue records are selected by the service and delivered through `AppsScriptORAAdapter` in `ora.py:139-259`.
4. ORA Apps Script maps `athleteId` to an active participant NIK using `Strava_Athlete_Map`; unmapped/invalid records receive statuses rather than being silently rewarded. Evidence: `Code.gs:437-592`.
5. The adapter validates response statuses and summary counts before updating local sync state.

## Delivery contract

Request fields: `action=syncStravaActivities`, `source=ORA_StravaSync`, configured secret, and validated activity array. The endpoint must be HTTPS Google Apps Script `/macros/s/.../exec`; redirects are limited to trusted Google hosts in `ora.py:190-199`.

Expected response: JSON envelope with `statuses` per activity, `summary`, and optional `received`, `inserted`, `updated`. Statuses are `NEW`, `DUPLICATE`, `UNMAPPED`, or `INVALID`; malformed or inconsistent responses are errors (`ora.py:231-259`).

## Duplicate and retry controls

- Local `activity_id` is a SQLite primary key (`storage.py:35-92`).
- Smart duplicates compare athlete, type, start time, and distance (`dedup.py:59-70`).
- Sync/recovery/audit tables preserve attempts and outcomes (`storage.py:71-176`).
- Scheduler configuration is restricted to `Asia/Jakarta`, `TODAY_ONLY`, supported intervals, and bounded retries (`scheduler.py:9-33`, `:100-159`).

## Migration recommendation

REWRITE the delivery worker as a small server-side job or retain STRAVA_SYNC behind a stable adapter during migration. Preserve activity IDs, mapped NIK, source references, status history, duplicate relations, and retry/recovery history. Do not move scraping into the PWA. Establish an idempotency key and unknown-outcome reconciliation policy before enabling production delivery.

## Not verified

No live Strava scraping, ORA endpoint request, account session, queue mutation, or production data access occurred. Exact deployed Apps Script secret/configuration and current athlete mappings are unknown.


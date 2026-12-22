# ORA_NEXT-G STRAVA Ingestion Contract

Status: proposed compatibility contract; STRAVA_SYNC remains external on ROG Phone 6/Termux.

## Request

`POST /api/v1/integrations/strava/activities` with a service-authenticated request containing:

- `source_system`: `ORA_StravaSync`
- `idempotency_key`: unique per delivery attempt/request
- `activities`: array of normalized activity objects
- per activity: source activity ID, athlete ID, mapped participant reference or mapping evidence, activity type, UTC start, source local date/timezone, duration seconds, elapsed seconds, distance kilometers, pace if available, elevation meters if available, source URL/reference, and source payload version

Exact JSON names remain a contract decision and must be fixture-tested before implementation.

## Response semantics

Return one status per activity: `NEW`, `DUPLICATE`, `UNMAPPED`, or `INVALID`, plus a request ID, batch summary, and safe reason code. A successful `DUPLICATE` is terminal and must not issue rewards. Never return NIK in public response bodies; use opaque participant IDs or masked operational references.

## Security

Use a dedicated service credential or signed request, rotation, timestamp/nonce replay protection where practical, and rate limits. Store only a hash/fingerprint of credentials in logs/audit. Reject invalid source markers, oversized batches, malformed IDs, impossible dates, negative values, and unknown participants.

## Retry and unknown outcome

The caller retries the same idempotency key and source activity IDs. The server returns the retained result. If the caller receives no response after a possible commit, it queries a batch/status endpoint or retries idempotently; it must not blindly create a new request key.

## Cutover compatibility

Until cutover, preserve the Apps Script action/response adapter documented in the Sprint 0.2 contract. Do not modify STRAVA_SYNC or execute delivery in this sprint.


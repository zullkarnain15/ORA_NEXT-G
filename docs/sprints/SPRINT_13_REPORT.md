# Sprint 13 — STRAVA_SYNC Live Data Integration

Date: 2026-12-24

Status: **PARTIAL**

## Scope and existing contract audit

The sprint reused the existing integration path. No scraper, SQLite database,
Chromium profile, PostgreSQL schema, or scheduler was recreated.

- ORA ingestion remains `POST /api/v1/integrations/strava/activities` with
  separate Bearer authentication (`backend/app/routes.py:348-357`).
- Athlete directory and mapping remain keyed by Strava Athlete ID; unmapped
  payloads remain in `strava_pending_activities` with
  `PENDING_MAPPING` (`backend/app/models.py:522-559`).
- Activity uniqueness remains database-enforced by source identity and
  idempotency key (`backend/app/models.py:92-111`). XP, reward, and streak
  creation continues through the existing `submit_activity` path
  (`backend/app/services.py:388-470`).
- STRAVA_SYNC already uses the ORA_NEXT-G adapter, Bearer token, bounded retry,
  and the existing SQLite delivery queue
  (`D:/STRAVA_SYNC/strava_sync/ora.py:99-223`,
  `D:/STRAVA_SYNC/strava_sync/service.py:583-706`).

## Implementation

`ORA_NEXT-G` commit `1ae7bb095629` hardens ingestion transaction boundaries:

- Concurrent first submissions of the same batch now return a safe
  `INGESTION_IN_PROGRESS` conflict or the completed idempotent response instead
  of exposing a database error.
- Concurrent athlete-directory and pending-activity creation uses savepoints
  around existing unique constraints.
- Concurrent mapped activity insertion resolves a unique source-identity race
  as `DUPLICATE`; XP/reward creation remains inside the same protected
  transaction boundary.
- Sync completion monitoring now separates `DELIVERED`, `DUPLICATES`,
  `PENDING MAPPING`, and `FAILED` counters while retaining the existing Admin
  Center design and retry actions.

## Validation

- Frontend: typecheck PASS, lint PASS, production build PASS, 7 tests PASS.
- Backend system tests: 10 PASS.
- STRAVA_SYNC regression suite: 15 PASS across ORA adapter/API/storage tests.
- PostgreSQL integration suite includes the new concurrent ingestion test, but
  was not executable locally because no disposable `ORA_TEST_DATABASE_URL` was
  configured. This is an explicit residual verification gap.
- No secrets, tokens, private keys, or production exports were committed.

## Live VPS UAT

The ORA release was deployed once at
`/srv/ora-next-g/releases/1ae7bb095629`; ORA health returned HTTP 200 and both
`ora-next-g-backend` and `strava-sync.service` are active. The STRAVA_SYNC
release was already correct and required no code redeployment.

Live configuration remained:

- `ORA_NEXT_G` mode `LIVE`, endpoint loopback-only, authenticated, and
  connection `CONNECTED`.
- Strava session `CONNECTED` / `active`.
- `strava_feed_url` unchanged at the OTO Running Club recent-activity page.
- Scheduler settings unchanged at `enabled=false`.
- SQLite and PostgreSQL were preserved; no migrations, resets, or scraping jobs
  were run for the delivery test.

The controlled no-scrape retry used 20 existing real SQLite activities. ORA
received all 20 and returned `UNMAPPED: 20` with no failures. Two previously
absent pending rows were retained in PostgreSQL, bringing `PENDING_MAPPING` to
141. Replaying the same queue again returned the same `UNMAPPED: 20` result;
the SQLite queue remained at 20 `UNMAPPED` records.

Duplicate and concurrent submission were tested with an existing real
`strava_sync` PostgreSQL activity. Two concurrent requests both returned
`DUPLICATE: 1`; the source activity row count remained 1. Final PostgreSQL
counts were activities 85, XP ledger 18, rewards 20, quest claims 16, and
pending mapping 141.

## Final assessment

The live authenticated delivery path, unmapped recovery queue, replay
protection, concurrent duplicate protection, and Admin Center delivery summary
are PASS. Full mapped-new-activity XP/quest validation is **NOT VERIFIED**:
the fresh VPS SQLite currently has 20 activities across 15 athletes, but none
matches the two active PostgreSQL athlete mappings. Assigning a real athlete to
a participant would require an owner-approved identity decision, so no mapping
was invented during this sprint.

No automatic scheduler cutover was performed.

## ROG external delivery readiness

- Public ORA ingestion endpoint: `https://lab-ora.web.id/api/v1/integrations/strava/activities`.
- HTTPS health was verified externally and from the VPS with HTTP 200. The ROG-device
  network path still requires the owner to run the Termux curl check below because
  the ROG service is currently stopped.
- The configured Bearer token was verified without a database write: the endpoint
  accepted authentication and returned `INVALID_SOURCE` for an intentionally invalid
  source-system probe. No token value is recorded here.
- No second token was provisioned. The current ORA contract has one ingestion token,
  and the existing VPS adapter is already authenticated with it; rotating it would
  risk the working VPS delivery path.
- The controlled ROG test is queue-only: start the service with scheduler disabled,
  call `POST /ora/retry-pending` using existing SQLite rows, repeat once for replay
  protection, and compare PostgreSQL activity, XP, reward, and quest counts. No
  scrape or legacy Google Sheets delivery is part of this test.

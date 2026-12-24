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

## HOTFIX 13.1.1 audit and validation

- Read-only VPS audit confirmed the new payload carries `activity_id`,
  `athlete_id`, `start_date_utc`, `distance_km`, `duration_seconds`, and
  `pace_seconds_per_km`; ORA persists `source_activity_id`, `source_athlete_id`,
  participant UUID, `started_at`, distance, duration, derived pace, and status.
- Legacy activities retain their existing synthetic `source_activity_id` values;
  no migration or mass ID change was performed.
- Sample `21394031352` / athlete `196705041` remains `PENDING_MAPPING`. The
  athlete directory row exists, but no persistent participant mapping exists and
  no matching participant nickname was found. No mapping was guessed.
- The hotfix adds exact activity-ID duplicate detection, legacy exact matching on
  participant/timestamp/distance, and review-only `ActivityDuplicateRelation`
  records for close legacy matches. Pending reconciliation uses the same path, so
  XP is not granted on retries or exact legacy matches.
- Local syntax and non-database regression tests passed; STRAVA_SYNC adapter/API
  tests passed. The new PostgreSQL integration test is NOT VERIFIED because no
  disposable `ORA_TEST_DATABASE_URL` is configured. VPS deployment and live UAT
  are therefore intentionally **BLOCKED** pending disposable-DB validation and
  owner confirmation of the correct participant for athlete `196705041`.

## HOTFIX 13.1.2 — VPS Strava Activity Sync & Mapping Recovery

### Read-only VPS audit

- Job `4d4ebb6617f84af9931c89ef1d3cb49f` completed with 40 feed items, 20
  unique activities, 20 duplicate feed entries, 0 new records delivered, and
  20 `UNMAPPED` delivery results.
- All 20 real Activity IDs were present in VPS SQLite, so no rescrape was
  required. PostgreSQL contained 1 of the 20 as a synced activity and the
  other 19 as `PENDING_MAPPING`; none was a PostgreSQL duplicate of a missing
  activity.
- The cause was queue selection in STRAVA_SYNC: the post-scrape path called
  normal sync without retrying persisted `UNMAPPED` records, so the ORA request
  received 0 records. This was not a Strava feed or PostgreSQL ingestion
  failure.

### Implemented changes

- STRAVA_SYNC now delivers persisted `PENDING`, `UNMAPPED`, and
  `RETRY_PENDING` records from the completed scrape result without scraping
  again, while leaving `SYNCED` records out of the delivery batch.
- ORA mapping remap reuses an inactive mapping row for the same Strava athlete,
  then reconciles its pending activities. This addresses the observed inactive
  unique-constraint conflict without changing activity IDs or legacy data.
- Strava Athletes and Activity History now filter the complete server-side
  dataset by search, mapping/status, guild, and date; paginate at 10/25/50/100;
  expose pending/synced counts; sort pending and synced activity rows together
  by activity date; and support Clear Filters.

### Validation and deployment status

- STRAVA_SYNC focused regression plus existing adapter/API tests: **10 passed**.
- ORA backend system/migration tests: **13 passed** using the repository's
  Python 3.12 virtual environment.
- Frontend typecheck, lint, 7 tests, and production build: **PASS**.
- `git diff --check`: **PASS**; no secrets or production data were added.
- A disposable PostgreSQL integration database was not available, so the
  database-backed remap/concurrency test remains **NOT VERIFIED** locally.
- VPS SSH verification was blocked in this run by `Permission denied
  (publickey)` before deployment. Therefore these changes are not claimed as
  deployed and the live 20-row replay was not rerun after the fix.

### Status

**PARTIAL / BLOCKED for deployment validation.** The root cause and minimal
fix are implemented and locally validated, but acceptance still requires a
successful VPS deployment, live no-rescrape replay, and owner-confirmed mapping
for at least one real athlete before claiming mapped activity/XP success.

### HOTFIX 13.1.2 deployment continuation — 2026-12-24

- ORA release `dcb5f307b861` is active at `/srv/ora-next-g/current`; the
  backend service is active and `/api/v1/health` returned `status=ok`.
- The standard deployment initially stopped before activation because the
  existing `/etc/ora-next-g/backend.env` mode was `600`, although the
  deployment's Alembic step runs as `ora-next-g`. Its content was not changed;
  the mode was corrected to `640`, after which the normal atomic deployment
  completed and Alembic passed.
- STRAVA_SYNC release `783998f83ce9` is active at `/srv/strava-sync/current`;
  `/health` returned `ok` and the systemd service is active. The old code was
  retained as `/srv/strava-sync/current.previous-783998f83ce9` for rollback.
- SQLite scheduler setting remains `enabled=0`. No scheduler setting,
  Chromium profile, `/var/lib/strava-sync` data, `/etc/strava-sync` config,
  ROG device, or PostgreSQL data was reset or migrated.
- Authenticated no-scrape replay 1: received 20, inserted 0, `UNMAPPED=20`,
  failures 0. Replay 2 produced the same result. Current PostgreSQL counts
  after both replays are activities 86, pending rows 142, XP ledger 19,
  rewards 21, and quest claims 16; the target set remains 1 `SYNCED` and 19
  `PENDING_MAPPING`.
- Deployed Admin Center assets contain the new server-side filter/pagination
  code and both Strava endpoints are reachable. An unauthenticated probe
  correctly returned 401. Live authenticated UI interaction could not be
  completed because the local browser-access host was unavailable in this
  session.
- Remapping was not performed: the exact owner-confirmed Strava Athlete ID to
  ORA NIK pair was not supplied in the deployment request. No participant
  identity was guessed, so mapped activity, XP, and quest progression remain
  NOT VERIFIED.

Deployment status: **DEPLOYED / UAT PARTIAL**. Service health, queue replay,
and duplicate protection passed; owner-confirmed remapping and authenticated
Admin Center interaction remain required for final acceptance.

## STRAVA Automatic Session Recovery Hotfix

- STRAVA_SYNC commit `0278c92bade8` was pushed and deployed at
  `/srv/strava-sync/releases/0278c92bade8`; the previous application release
  was retained for rollback.
- Automatic recovery now uses the persistent Chromium profile, clicks only a
  visible Strava Google sign-in control, selects only an exactly matching
  visible Google account, and stops for CAPTCHA, MFA, password, OTP, passkey,
  account mismatch, timeout, or missing identity. Credentials and OTPs are not
  automated or logged.
- Successful recovery is followed by a fresh authenticated Strava feed check.
  Scrape and activity-recovery jobs can safely replay once after recovery;
  duplicate protection remains in the existing queue and ORA delivery path.
- Local regression: 142 passed, 2 skipped. Frontend typecheck, lint, 7 tests,
  and build passed.
- Live VPS UAT after deployment: service health `online`; session check returned
  `active`/`CONNECTED` on the configured OTO Running Club feed; Re-login Now
  safely returned `CONNECTED`; scheduler setting remained disabled.
- Live expired-session recovery was **NOT VERIFIED** because the current
  authenticated Chromium profile was preserved and no cookies were cleared or
  invalidated to manufacture an expiry. The VPS account settings currently have
  no target Google email, automatic recovery disabled, and no trusted Strava
  athlete binding. Enabling recovery without owner-confirmed identity would
  incorrectly enter `WAITING_FOR_CONFIRMATION`, so configuration was left
  unchanged.
- Activity Import via Strava URL is not present in the current repositories;
  this hotfix did not create that separate feature or expand scraping.

Recovery status: **DEPLOYED / PARTIAL**. Active-session and safe no-op recovery
passed live; genuine expired-session recovery, Google-account binding, and
Activity Import integration remain owner/configuration blockers.

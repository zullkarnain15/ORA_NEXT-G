# Hotfix — Strava Activity Import Performance Regression

Date: 2026-12-29
Status: hotfix deployed; live end-to-end replay remains blocked by the available Strava link

## Root cause

The regression was introduced by `b25c079` in
`backend/app/activity_import_worker.py`. The worker was changed to bind its
SQLAlchemy session to the same PostgreSQL connection used for the advisory FIFO
lock. That connection remained checked out while STRAVA_SYNC performed browser
session checks and activity extraction (up to 90 seconds).

Production is configured with `ORA_DATABASE_POOL_SIZE=2`, the default overflow
of `1`, and a five-second pool timeout. The backend journal at 2026-12-29
showed `sqlalchemy.exc.TimeoutError: QueuePool limit of size 2 overflow 1
reached`, followed by HTTP 500 responses. This explains why submissions were
not visible to the participant and why the frontend reported an unexpected
backend error. STRAVA_SYNC also returned successful session-check HTTP calls,
while the ORA recovery monitor recorded transient `SESSION_UNAVAILABLE`
responses; the pool exhaustion was the application regression that turned the
incident into API failures.

A second observability defect caused background records without `request_id` to
emit `Logging error`/`KeyError: request_id`, hiding useful recovery diagnostics.

The follow-up screenshot was a different, reproducible failure. The submitted
`https://strava.app.link/...` value is a Branch/Strava app deep-link. The VPS
browser does not have the mobile Strava app, so its HTML fallback returned
`www.strava.com/onboarding` instead of exposing `/activities/<id>`. Valid copied
links can be resolved through Branch's link data and then opened in the logged-in
Strava web session; the specific screenshot link returned Branch HTTP 404 and is
not recoverable by the browser. Session health was independently verified as
`CONNECTED`/`active`; this failure is link resolution, not session recovery,
FIFO, or PostgreSQL.

## Minimal fix

- Keep the PostgreSQL advisory lock only for short FIFO claim and status update.
- Close the claim connection before browser extraction, OCR, or delivery.
- Re-open a normal session for the background processing phase.
- Treat stale non-OCR `PROCESSING` rows as recoverable using
  `ORA_ACTIVITY_PROCESSING_STALE_SECONDS` (default 900 seconds), so a worker
  restart cannot leave the queue permanently blocked.
- Attach the existing `RequestIdFilter` to root handlers so background logs
  have a safe request-id value.
- Preserve safe HTTP 422 error details from STRAVA_SYNC and classify unresolved
  activity links separately from session failures.
- Resolve valid copied `strava.app.link` URLs through the Branch link API before
  sending the canonical activity URL to the authenticated STRAVA_SYNC browser.
- Keep the participant import and verification guidance centered on the link
  copied from Strava's activity share action; no manual URL conversion is
  required.
- No Redis, Celery, new queue infrastructure, gameplay formula, UI redesign,
  migration, or production data mutation was added.

## Evidence and regression tests

- Red repro before the fix: `test_queue_worker_releases_claim_connection_before_external_processing`
  failed with `database pool exhausted while extraction is running`.
- Green after the fix: the same test passes and asserts the claim connection is
  returned before external processing.
- 100 synthetic submissions are accepted as `QUEUED` without calling activity
  extraction in the request handler.
- Existing duplicate, session recovery, date normalization, and worker retry
  contract tests pass.
- STRAVA_SYNC HTTP 422 parsing regression passes and maps unresolved links to a
  specific actionable failure reason.
- Branch resolver contract tests pass for canonical activity extraction and
  browser fallback when the resolver is temporarily unavailable.
- Non-database backend regression: PASS.
- Frontend Vitest, typecheck, production build, and ESLint: PASS.
- PostgreSQL integration tests: NOT RUN because no disposable
  `ORA_TEST_DATABASE_URL` is configured. Production PostgreSQL was not used as
  a test database.

## Production verification

- Release `c7ba1df105c2` is active on `ora-lab-01`.
- Deployment created backup `ora-dev-20261229T021836Z.dump`; Alembic completed
  transactionally and `/health` plus `/ready` returned OK/ready.
- After restart, no new `QueuePool TimeoutError`, `unhandled_request_error`,
  `Logging error`, or HTTP 500 was observed in the backend journal.
- STRAVA_SYNC session probe returned `CONNECTED`/`active`.
- The only existing submission remained preserved in PostgreSQL and is no
  longer stuck in the queue. Its stored URL returned STRAVA_SYNC HTTP 422:
  `The browser did not resolve the link to a Strava activity.` No activity, XP,
  quest, or reward row was created by this failed replay.
- A real successful submission-to-activity replay is intentionally not claimed:
  the available verified link is stale/unresolvable, and the currently active
  STRAVA_SYNC browser account is not the participant mapping for that link.
- Follow-up production probe of the screenshot link reproduced HTTP 422 with
  `The browser did not resolve the link to a Strava activity.` The browser
  session check remained healthy.
- Post-deployment read-only probe confirmed a valid Branch share link is
  resolved by ORA to an activity ID before STRAVA_SYNC is called. The screenshot
  link returns `ACTIVITY_LINK_UNRESOLVED` because Branch returns HTTP 404 for
  that link.

## Acceptance gates

- [x] Submission path performs validation, identity check, and durable queue insert only.
- [x] FIFO worker remains single-flight and persistent.
- [x] No hardcoded submission-count cap was added.
- [x] Duplicate/idempotent delivery path remains unchanged.
- [x] Production health/readiness were observed after deployment.
- [ ] One real participant submission is proven from request through activity, XP, and quest persistence.
- [ ] Duplicate replay is proven not to create a second activity or reward.
- [ ] Post-deployment queue, service, and database health are recorded.

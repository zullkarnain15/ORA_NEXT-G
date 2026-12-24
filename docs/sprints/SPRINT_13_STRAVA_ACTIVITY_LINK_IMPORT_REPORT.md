# Strava Activity Link Import — Implementation Report

Date: 2026-12-24

## Status

PARTIAL — implemented through the existing authenticated VPS browser session;
live owner UAT is still required.

## Audit findings

- ORA already has the shared `activities` table and idempotency/reward path in
  `backend/app/services.py:388-489`.
- STRAVA_SYNC delivery is a separate authenticated ingestion contract in
  `backend/app/routes.py:360-367` and `backend/app/integrations.py:191-388`.
- The existing STRAVA_SYNC `BrowserEngine` and `recover_activity()` already
  navigate Strava through the persistent Chromium profile and extract the
  activity detail DOM/props through CDP.
- No participant OAuth is used. The new flow accepts only HTTPS Strava direct or
  short links, resolves them in that browser, and requires the extracted
  Athlete ID to be mapped to the logged-in ORA participant.

This browser flow is intentionally separate from the official API flow. It does
not claim API OAuth access and only works for activity pages visible to the
existing authenticated browser session.

## Change made

- Added STRAVA_SYNC `POST /activity/import/preview`, reusing the existing
  `BrowserEngine` and `recover_activity()` path.
- Added deepview fallback for `strava.app.link` pages that embed the official
  Activity ID in JavaScript instead of issuing an HTTP redirect.
- Verified the owner-provided short link on VPS: Activity ID `20958632032`,
  Athlete ID `141522935`, title `Evening Run`, distance `4.06 km`, duration
  `1799 s`, and pace `443 s/km` were extracted from the authenticated page.
- The live replay reached the mapping guard and remained in recovery as
  `FAILED` because Athlete ID `141522935` has no active ORA mapping. No
  participant identity was guessed and no activity/XP row was created.
- The recovery replay now records Athlete Directory `141522935` (`Zulkarnain
  Shiddiq`) as unmapped and Activity History entry `20958632032` as
  `PENDING_MAPPING`, preserving the extracted payload for remapping.
- Added secure Strava URL validation for direct and `strava.app.link` links.
- Share text copied from Strava is also accepted, for example
  `Check out my run on Strava: https://strava.app.link/...`; ORA extracts and
  validates the HTTPS Strava URL before queueing it.
- Changed the participant action to submit the link immediately. ORA persists
  the link as `QUEUED` without opening the browser during the user request.
- Added a single-flight VPS queue worker that resolves links one at a time
  through STRAVA_SYNC, then delivers mapped activities directly through the
  existing ORA activity/XP/quest service. Successful delivery is `DELIVERED`,
  idempotent replay is `ALREADY_SYNCED`, and extraction or delivery failures
  remain `FAILED`.
- Added user history polling so the final review and activity result appears in
  the participant interface without a page refresh.
- Removed the participant-card explanatory paragraph and Admin Center
  approve/reject controls. Admin Center now shows the automatic processing
  queue; activities without a valid Athlete mapping remain in recovery as
  `PENDING_MAPPING`.
- Re-submitting the same FAILED link requeues that single submission without
  scraping a second time or creating a second reward.
- Historical `PENDING_REVIEW` rows are replayed from their stored payload by
  the worker, without scraping again. Delivery reuses the existing activity
  ingestion/reward/idempotency service and validates the active mapping again.
- Concurrent activity delivery now treats either the idempotency key or the
  Strava source activity ID collision as `DUPLICATE`, preventing a second XP
  grant.
- Scheduler, ROG, Chromium profile, and existing Strava session were not changed.

## Validation

- STRAVA_SYNC focused tests: 36 passed.
- STRAVA_SYNC full regression: 145 passed, 2 skipped.
- Frontend unit tests: 9 passed.
- Frontend typecheck: passed.
- Frontend production build: passed.
- Backend focused tests: 6 passed using `backend/.venv312`.
- Backend ruff: passed for the queue and route changes.
- Follow-up backend contract/regression tests: 31 passed without a database;
  backend ruff, frontend lint, typecheck, 9 frontend tests, and production
  build passed.
- Share-text URL regression coverage is included in the backend contract tests.
- Full PostgreSQL integration suite was not run because no disposable
  `ORA_TEST_DATABASE_URL` was configured; no production database was used as a
  substitute.
- ORA deployed to VPS release `96742959ceab`; service health and readiness are
  both OK, including PostgreSQL/schema readiness.
- STRAVA_SYNC deployed to VPS release `844aea0cf373`; service health is OK and
  `POST /activity/import/preview` is protected by the existing API
  authentication contract.
- Local ORA and STRAVA_SYNC working trees are clean and both commits are pushed
  to `origin/main`.
- Live owner-link UAT completed for activity `20958632032` after the timestamp
  fix; the active mapping was confirmed from PostgreSQL.
- Follow-up automatic-delivery patch plus the final queue UI cleanup deployed to
  VPS release `322ceb4d2b68`; ORA backend and STRAVA_SYNC are active and ORA readiness
  reports application, PostgreSQL, and schema `ready`.
- Before the final replay, activity `20958632032` was held in recovery because
  the detail payload had no usable date/timestamp; the active Athlete mapping
  was verified and no participant identity was guessed.
- Final live diagnosis found the mapping was active; the actual blocker was a
  Strava detail page that exposed only `Thursday, November 12, 2026` and no
  start timestamp. STRAVA_SYNC now captures that page date, and ORA uses a
  date-only UTC-midnight normalization when no start time is available.
- Controlled replay of the owner-provided link completed with submission
  `DELIVERED`, one PostgreSQL activity (`source_system=strava_import`), one XP
  ledger entry, one reward transaction, and the recovery record marked
  `SYNCED`. No duplicate activity was created.
- Admin Strava Activity History now includes both `strava_sync` and
  `strava_import` activities.

## Remaining UAT

Use a real link visible in the VPS Chromium session, verify the extracted
Athlete ID, submit it, and confirm that a valid mapped activity is delivered
without manual approval. Replay the same link and confirm no second activity or
XP ledger entry is created. An inaccessible/private page must remain a clear
failure and must not create a submission.

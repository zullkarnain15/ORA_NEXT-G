# Sprint 14 — OCR Activity Import V1

Status: implementation complete for local UAT handoff; production deployment and merge intentionally not performed.

## Implemented

- Extended the existing `activity_import_submissions` table with OCR source, private screenshot metadata, raw OCR text/TSV, extracted values, confidence, processing/validation/approval statuses, confirmation time, correction audit metadata, and bulk operation ID.
- Added Alembic migration `0019_ocr_activity_import_v1` with queue and quota indexes. Existing Strava link-import rows remain `STRAVA_LINK`.
- Added local Tesseract OCR execution with JPG, PNG, and WebP signature validation, upload byte/resolution limits, persistent private storage, and single-flight worker recovery for stale `PROCESSING` rows.
- Added generic extraction for Running, activity date, time, athlete/title, distance, duration, pace, absolute dates, Today, and Yesterday. Pace is calculated from distance and duration when absent.
- Added player upload/preview/confirmation/history/quota endpoints and the mobile-first Run panel. Player fields cannot be edited.
- Added backend quota serialization on the authenticated participant row. Only confirmed OCR submissions consume the Asia/Jakarta daily quota; failed extraction, re-upload, and pre-confirmation duplicate previews do not.
- Added GOOD/REVIEW/DUPLICATE validation, configured thresholds, cross-source duplicate checks, revalidation before approval, idempotent delivery through `submit_activity`, and audit-backed individual/bulk admin approval/rejection/correction endpoints.
- Added Admin Center OCR Submissions subtab with selection, bulk approval, review reasons, and duplicate blocking.

## Reference parser fixture

The supplied Strava map and no-map screenshots are not committed because they contain participant identity and real activity information. Their visible activity text is represented in `backend/tests/test_ocr_parser.py` and verifies:

`Zulkarnain Shiddiq · Running · Evening Run · 2026-11-12 · 18:19 · 4.06 km · 29:59 · 7:23/km`.

## Verification

- Frontend: `npm run lint`, `npm run typecheck`, `npm run build` — PASS.
- Backend: Ruff and focused parser/legacy contract tests — PASS.
- Full backend test command could not complete integration cases because no disposable `ORA_TEST_DATABASE_URL` PostgreSQL instance is configured; those tests fail at fixture setup, not in assertions.
- Actual screenshot OCR could not be executed on this workstation because the local `tesseract` executable is not installed. Runtime is intentionally fail-closed with a clear configuration error; install Tesseract or set `ORA_OCR_TESSERACT_COMMAND` before UAT.

## Known limitations before UAT

- Desktop/mobile rendered screenshots and actual OCR processing time/peak RAM are not measured yet because the backend service, PostgreSQL UAT database, and Tesseract runtime are unavailable in this workspace.
- `OCR_SUBMISSION_ENABLED` remains disabled by default and must be enabled through Admin Center configuration for UAT.
- The reference JPEGs remain local test inputs only and are not production data or repository fixtures.

# Business Rules Catalog

The rules below are source-confirmed unless marked NOT VERIFIED. Exact values held in live Config or Sheets were not accessed.

## Identity and access

- NIK is the participant logical identity; PIN is credential material and must never be returned. Evidence: legacy Apps Script `Code.gs:122-131`; legacy Admin `BACKEND_SHEET_MAP.md:7-10`.
- Login requires NIK and PIN; inactive participants are rejected. Evidence: `Code.gs:314-319`; `auth_repository.dart:33-43`.
- A login may require nickname activation; the client treats the returned session as pending until activation. Evidence: `auth_api.dart:15-41`; `auth_repository.dart:44-65`.
- Session expiry or `UNAUTHORIZED`/`SESSION_EXPIRED` clears the local session and returns to login. Evidence: `auth_repository.dart:17-30`, `:117-143`, `:153-164`.
- Admin authentication is a separate contract and role model; it must not reuse participant PIN flows. Evidence: legacy Admin `backend-dev/AdminCode.gs` and `docs/SPRINT_00_AUDIT.md`.

## Activities and consistency

- `ActivityId` is the primary logical identity for activities. Existing activities are updated or inserted by ID rather than blindly appended. Evidence: `Code.gs:450-567`; `activity_store.dart:71-85`.
- Activities with no valid active participant mapping are not eligible for normal delivery/rewarding and are reported as unmapped/invalid by sync paths. Evidence: legacy Apps Script `Code.gs:487-509`; legacy STRAVA_SYNC `ORA_BACKEND_PATCH_6_1.md`.
- The backend limits a Strava sync batch to 500 activities. Evidence: `Code.gs:36`, `:439-443`.
- STRAVA_SYNC performs smart duplicate detection using same athlete, activity type, start time within 60 seconds, and distance within 3%; this rule is source-confirmed in `dedup.py:59-70`. It must not be treated as the only server-side protection.
- Sync states and recovery are persisted in STRAVA_SYNC SQLite. Evidence: `storage.py:71-176`; `processing.py:19-45`.

## XP, levels, quests, and streaks

- Activity XP, level calculation, and User_Stats aggregation are backend responsibilities. Evidence: `Code.gs:9-13`; `:3596-3605`; `:965-1101`.
- Level thresholds are data-driven by `Level_Master.Required_Total_XP`; exact thresholds are not known without a sanitized export. Evidence: `Code.gs:139`, `:171-185`.
- Quest progress is calculated from activities, stats, and attendance-related data; reward claims are stored in `Quest_Claims`. Evidence: `Code.gs:186-194`; `:2994-3157`; `:3559`.
- Claim idempotency is documented by the backend scope comment and `claimQuestReward` endpoint, but the exact conflict behavior must be regression-tested against a fixture. Evidence: `Code.gs:9-14`, `:352-357`.
- Attendance streaks depend on event date/time and `CountForStreak`; exact timezone normalization must be preserved. Evidence: `Code.gs:206-230`, `:2648-2674`, `:2829-2874`.

## Attendance

- Attendance is feature- and QR-flag gated by active configuration. Evidence: `Code.gs:1753-1763`, `:1862-1864`.
- Attendance writes records and attendance-related XP/statistics without changing running activities. Evidence: `Code.gs:1753-1756`.
- Event windows, QR tokens, status, and streak inclusion are event fields. Evidence: `Code.gs:206-217`.

## Configuration and operations

- Config, levels, quests, guilds, and attendance rewards are cached with explicit TTLs and invalidated on relevant sheet edits. Evidence: `Code.gs:82-118`, `:382-395`.
- STRAVA_SYNC scheduler accepts only defined intervals, `Asia/Jakarta`, and `TODAY_ONLY`; it uses bounded retry. Evidence: `scheduler.py:9-33`, `:100-159`.
- STRAVA_SYNC configuration uses optimistic `config_version` conflict handling and records update source. Evidence: `storage.py:17-22`, `:176-187`; `api.py:239-250`.

## Not verified

Live configuration values, exact reward/XP numeric constants, current sheet row counts, production deployment versions, and exactly-once behavior after an unknown network outcome require controlled fixtures or staging evidence.


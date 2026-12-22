# API Contract Inventory

## ORA Apps Script web app

Source: legacy Apps Script `Code.gs:241-379`; client call sites in the legacy Flutter feature modules.

### GET actions

`health`, `config`, `levels`, `quests`, and `iphoneShortcut` are documented as public GET actions in `Code.gs:237-260`. Deployment/runtime availability is NOT VERIFIED.

### POST actions

`login`, `activateNickname`, `updateNickname`, `submitActivity`, `createImportToken`, `getImportPayload`, `consumeImportToken`, `getActivityHistory`, `getUserStats`, `getGuildSummary`, `getGuildDirectory`, `getLeaderboard`, `getGuildData`, `getQuestProgress`, `claimQuestReward`, `submitAttendance`/`checkinAttendance`, `syncStravaActivities`, `config`, `levels`, and `quests` are routed in `Code.gs:313-370`.

Responses use the source helpers `jsonSuccess_` and `jsonError_`; unexpected errors are returned as `INTERNAL_ERROR` in `Code.gs:372-379`. The Flutter client validates required response fields and maps known error codes in `auth_api.dart` and `auth_repository.dart`.

## STRAVA_SYNC local API

Source: legacy STRAVA_SYNC `strava_sync/api.py:131-340`.

| Method/path | Purpose | Auth/side effects |
|---|---|---|
| GET `/health` | Service health | Public health response |
| POST `/auth/session`, `/auth/logout` | Local dashboard session | API secret/session cookie |
| GET `/status`, `/session/status`, `/account` | Runtime/account status | Admin dependency |
| PUT `/account` | Account settings | Versioned write |
| POST `/account/session/check`, `/reconnect`, `/confirm`, `/manual-login` | Browser-session workflow | Admin; interactive/browser side effects |
| GET `/account/recovery-history` | Recovery audit | Admin/read |
| POST `/scrape/start` | Start scrape job | Admin/job side effect |
| GET/PUT `/scheduler/settings`, GET `/scheduler/status` | Scheduler control | Admin/versioned write |
| GET/PUT `/ora/settings`, POST `/ora/test-connection` | ORA adapter configuration/connectivity | Admin; test can contact configured endpoint, not run in this audit |
| GET `/ora/status`, `/ora/queue`, `/ora/audit` | ORA queue/status | Admin/read |
| POST `/ora/retry-pending`, `/retry-unmapped`, `/retry-recovery`, `/delete-invalid` | Queue actions | Admin/write |
| GET `/scrape/status/{job_id}`, `/scrape/result/{job_id}`, `/history`, `/scheduler/audit` | Job/history reads | Admin/read |
| POST `/sync` | Manual sync | Admin/write |

## ORA_ADMIN contract

Source: legacy Admin `src/api/httpAdminApi.ts`, `contracts.ts`, `backend-dev/Code.gs:368-391`, and `docs/STRAVA_SYNC_INTEGRATION_CONTRACT.md`.

Admin actions include `adminHealth`, `adminLogin`, `adminSession`, `adminLogout`, `adminDashboard`, `adminParticipants`, `adminParticipantSearch`, `adminParticipantDetail`, `adminGuilds`, `adminGuildDetail`, `adminActivities`, `adminActivityDetail`, `adminAuditLogs`, and `mapStravaAthlete`. Admin requests carry a session token; UI permissions include dashboard, participant, guild, activity, mapping, and audit capabilities. Exact deployed routing and roles remain NOT VERIFIED.

## STRAVA_SYNC → ORA delivery contract

`AppsScriptORAAdapter` posts JSON to a configured HTTPS Google Apps Script `/exec` endpoint with `action: "syncStravaActivities"`, `source: "ORA_StravaSync"`, an out-of-band secret, and an `activities` array. Evidence: legacy STRAVA_SYNC `strava_sync/ora.py:190-199`; legacy Admin `docs/STRAVA_SYNC_INTEGRATION_CONTRACT.md:5-20`.

The response must contain per-activity statuses and a summary consistent with the statuses; accepted statuses are `NEW`, `DUPLICATE`, `UNMAPPED`, and `INVALID` in legacy STRAVA_SYNC `ora.py:51-54`, `:231-259`.


# Legacy Data Dictionary

This is a code-declared logical dictionary, not a live database export. Headers are declared in legacy Apps Script `Code.gs:122-234` and summarized in the legacy Admin `BACKEND_SHEET_MAP.md`.

| Sheet/table | Columns | Key/relationships | Migration notes |
|---|---|---|---|
| `Participants` | `NIK`, `PIN`, `Nickname`, `Division_Guild`, `Status`, `Created_At`, `Updated_At` | `NIK` logical key; guild/division reference | Preserve NIK exactly; hash/rotate credentials in target; never migrate plaintext PIN into logs |
| `Config` | `Config_Key`, `Config_Value`, `Data_Type`, `Description`, `Active` | Config key | Preserve active filtering and typed conversion; exact values need sanitized export |
| `Level_Master` | `Level`, `Level_Name`, `Required_Total_XP`, `Active` | Level threshold | Preserve ordered thresholds and active state |
| `Quest_Master` | `Quest_ID`, `Quest_Name`, `Quest_Type`, `Target_Value`, `Unit`, `Reward_XP`, `Period_Type`, `Start_Date`, `End_Date`, `Active` | Quest ID | Preserve periods, dates, target units, and reward values |
| `Activities` | `ActivityId`, `NIK`, `Nickname`, `Division`, `StartTime`, `EndTime`, `DurationSec`, `DistanceKm`, `AvgPace`, `Status`, `Source`, `DeviceTime`, `SyncedAt`, `CreatedAt`, `UpdatedAt`, `SourceRef`, `SourceUrl` | Activity ID; NIK participant | Activity ID must be unique; retain source/source reference and original timestamps |
| `User_Stats` | `NIK`, `Nickname`, `Division`, `TotalActivities`, `TotalDistanceKm`, `TotalDurationSec`, `TotalXP`, `CurrentLevel`, `CurrentLevelName`, `NextLevelXP`, `LastActivityId`, `LastActivityAt`, `UpdatedAt` | NIK participant; last activity reference | Treat as derived/reconcilable, not the sole historical source |
| `Quest_Claims` | `ClaimId`, `NIK`, `QuestId`, `QuestName`, `RewardXP`, `Status`, `ClaimedAt`, `CreatedAt` | NIK + Quest ID logical relationship | Preserve claim history and enforce idempotency |
| `Guild_Master` | `GuildId`, `GuildName`, `DisplayName`, `Description`, `Status`, `SortOrder`, `CreatedAt`, `UpdatedAt` | Guild ID | Preserve display/order/status and participant mappings |
| `Attendance_Event_Master` | `EventId`, `EventName`, `EventDate`, `StartTime`, `EndTime`, `CountForStreak`, `QRToken`, `Status`, `CreatedAt`, `UpdatedAt` | Event ID | QR token is sensitive operational data; preserve event window/timezone semantics |
| `Attendance_Records` | `AttendanceId`, `EventId`, `NIK`, `Nickname`, `CheckInAt`, `BaseXP`, `StreakCount`, `StreakBonusXP`, `TotalXP`, `Status`, `CreatedAt` | Event + NIK | Preserve attendance history and reward breakdown |
| `Attendance_Reward_Master` | `RewardType`, `Milestone`, `XP`, `Status` | Reward type/milestone | Preserve active reward rules |
| `Shortcut_Icloud` | `LINK_ICLOUD` | Single configured link | Verify whether still required before migration |
| `Strava_Athlete_Map` | `AthleteId`, `AthleteName`, `NIK`, `Nickname`, `Guild` | Athlete ID to NIK | Mapping is a consistency boundary; one athlete mapped to multiple NIKs needs review |

## Local STRAVA_SYNC SQLite tables

Confirmed in legacy STRAVA_SYNC `strava_sync/storage.py:35-176`: `activities`, `scraping_history`, `scrape_jobs`, `sync_records`, `activity_duplicates`, `scheduler_settings`, `scheduler_state`, `configuration_audit`, `account_settings`, `session_state`, `recovery_history`, `activity_recovery_history`, `invalid_activity_tombstones`, `dashboard_sessions`, and `ora_settings`. Primary keys and foreign-key declarations are local queue/storage concerns and must not replace the canonical ORA historical records.

## Missing data evidence

No row counts, null rates, duplicate counts, foreign-key violations, date ranges, or sanitized sample values were collected. Those require an approved export or staging copy.


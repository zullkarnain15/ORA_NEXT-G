# Database Schema Catalog

Implementation status: all rows in this catalog have corresponding Sprint 2 SQLAlchemy models and initial migration structures. Values, historical completeness, and legacy row volumes remain unresolved until approved sanitized exports are available.

Volume values are intentionally `UNKNOWN` until a sanitized export is approved. Legacy columns below are source-declared; proposed PostgreSQL representations are design choices, not verified live schemas.

| Target entity | Legacy evidence/source | Proposed key and representation | Volume | Main risks |
|---|---|---|---|---|
| `participants` | Apps Script `Participants`: NIK, PIN, Nickname, Division_Guild, Status, Created_At, Updated_At | UUID surrogate PK; unique NIK; status enum/check; timestamps | UNKNOWN | Identity mismatch; credential migration |
| `participant_credentials` | PIN exists in Participants; hash format not verified | Separate credential hash, algorithm/version, changed_at; no plaintext PIN | UNKNOWN | Incompatible legacy PIN handling |
| `participant_sessions` | Apps Script/Flutter session token and expiry | Opaque token hash, participant FK, issued/expires/revoked timestamps | UNKNOWN | Token leakage/expiry |
| `divisions` | Division_Guild and legacy division fallback | Stable code/name table | UNKNOWN | Historical naming changes |
| `guilds` | `Guild_Master`: GuildId, GuildName, DisplayName, Description, Status, SortOrder, CreatedAt, UpdatedAt | UUID PK plus legacy ID unique; status/order | UNKNOWN | Orphaned memberships |
| `participant_memberships` | Participant Division_Guild and guild metadata | Participant/guild FK, valid_from/to, current flag | UNKNOWN | Lost membership history |
| `configurations` | `Config`: Config_Key, Config_Value, Data_Type, Description, Active | Key/versioned typed value; secret values prohibited | UNKNOWN | Unrecorded historical values |
| `levels` | `Level_Master`: Level, Level_Name, Required_Total_XP, Active | Integer level PK/unique threshold; active | UNKNOWN | Threshold drift |
| `quests` | `Quest_Master`: Quest_ID, Quest_Name, Quest_Type, Target_Value, Unit, Reward_XP, Period_Type, Start/End_Date, Active | UUID PK, legacy ID unique, version/period fields | UNKNOWN | Period ambiguity |
| `quest_claims` | `Quest_Claims`: ClaimId, NIK, QuestId, QuestName, RewardXP, Status, ClaimedAt, CreatedAt | Claim record with participant/quest/period FK and unique claim key | UNKNOWN | Duplicate reward claims |
| `activities` | `Activities`: ActivityId, NIK, Nickname, Division, Start/End, DurationSec, DistanceKm, AvgPace, Status, Source, DeviceTime, sync/create/update, SourceRef/Url | UUID PK plus source/provider/activity ID unique; UTC timestamps; numeric distance/pace; integer duration seconds | UNKNOWN | Duplicate IDs, units, bad timestamps |
| `activity_gps_points` | Flutter `location_points` local store | Activity/session FK, sequence unique per session, lat/lon precision, recorded_at | UNKNOWN | Privacy/volume; not all historical points may be exportable |
| `activity_import_batches` | Flutter share/import token flow | UUID batch, source, payload hash, received/consumed timestamps | UNKNOWN | Image/payload retention |
| `activity_sync_attempts` | Flutter `sync_queue`; STRAVA_SYNC `sync_records` | Idempotency key, activity FK, status, attempt count, next retry, response code | UNKNOWN | Unknown network outcomes |
| `activity_duplicate_relations` | STRAVA_SYNC `activity_duplicates`; Apps Script duplicate status | duplicate/canonical IDs, reason, detected_at, reconciliation flag | UNKNOWN | Incorrect suppression |
| `xp_ledger` | Activity/attendance XP and quest claims; historical transaction detail incomplete | Append-only participant ledger with source type/id, delta, rule version, idempotency key | UNKNOWN | Historical XP cannot be reconstructed fully |
| `xp_balances` | `User_Stats` derived totals | Participant PK, total XP, level projection, recalculated_at | UNKNOWN | Treating projection as authority |
| `streak_facts` | Activity and attendance streak calculations | Participant, streak type, date key, count/source; derived and rebuildable where evidence permits | UNKNOWN | Timezone/date semantics |
| `events` | `Attendance_Event_Master` | UUID/legacy EventId unique, window, QR token hash, status, count_for_streak | UNKNOWN | Token exposure/window errors |
| `attendance_records` | `Attendance_Records` | Event/participant unique key, check-in timestamp, validation status | UNKNOWN | Duplicate check-ins |
| `attendance_reward_rules` | `Attendance_Reward_Master` | Reward type/milestone/XP/status unique | UNKNOWN | Config history |
| `reward_transactions` | Quest/attendance rewards and adjustments | Append-only unique business key, participant, source, XP delta | UNKNOWN | Double rewards |
| `admin_roles`, `admin_permissions`, `admin_sessions` | Admin contracts define SUPER_ADMIN/ADMIN/VIEWER and permissions | Separate role/session tables with expiry/revocation | UNKNOWN | Privilege escalation |
| `audit_events` | Admin audit contract and Apps Script audit records | Append-only actor/action/entity/request/result/timestamp JSON metadata | UNKNOWN | Sensitive payload logging |
| `integration_jobs` | STRAVA_SYNC jobs/scheduler/recovery tables | Job/source/status/idempotency/attempts/last error | UNKNOWN | Retry ambiguity |
| `migration_batches`, `migration_exceptions`, `reconciliation_results` | No direct legacy equivalent; required operational target | Batch metadata, quarantine records, metric comparisons | N/A | Weak auditability if omitted |


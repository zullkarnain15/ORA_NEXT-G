# Migration Field Mapping

Mappings below are based on source-declared headers. `UNKNOWN` means the legacy source or live data does not prove the target value/semantics.

| Legacy entity/field | Target | Transformation/validation | Evidence/status |
|---|---|---|---|
| Participants.NIK | participants.nik | Trim/validate as string; preserve exact identity; unique | Verified logical key |
| Participants.PIN | participant_credentials.credential_hash | Never import plaintext; hash compatibility must be tested or require controlled credential reset | Hash format unresolved |
| Participants.Nickname | participants.nickname | Trim/canonicalize under legacy uniqueness rules | Source-confirmed field |
| Participants.Division_Guild | participant_memberships + divisions/guilds | Resolve deterministic guild/division mapping; conflicts quarantine | Relationship history unresolved |
| Participants.Status | participants.status | Normalize known active/inactive values; unknown values quarantine | Source-confirmed field |
| Config.* | configurations | Preserve key/value/type/active; version snapshot | Live values unavailable |
| Level_Master.* | levels | Preserve level/name/threshold/active; validate ordering | Source headers verified; values unavailable |
| Quest_Master.* | quests | Preserve legacy ID, type, target, unit, period, dates, reward, active; version period | Values/period edge cases unresolved |
| Activities.ActivityId | activities.source_activity_id | Source ID plus source system unique | Verified identity concept |
| Activities.NIK | activities.participant_id | Resolve through participants.nik; orphan quarantine | Verified relationship intent |
| Activities.StartTime/EndTime | activities.started_at/ended_at | Convert to UTC with source timezone evidence; retain local date | Timezone data quality risk |
| Activities.DurationSec | activities.duration_seconds | Non-negative integer; do not infer missing values | Verified field |
| Activities.DistanceKm | activities.distance_km | Non-negative numeric km with fixed precision; no silent unit conversion | Verified field |
| Activities.AvgPace | activities.avg_pace_seconds_per_km | Normalize declared unit; invalid values quarantine | Unit semantics require fixture |
| Activities.Status/Source/SourceRef/SourceUrl | activities.status/source/source_reference/source_url | Enumerate known statuses; retain source provenance | Verified fields |
| User_Stats.* | xp_balances/stat projections | Import as reconciliation evidence/opening state; do not blindly treat as immutable history | Derived authority unresolved |
| Quest_Claims.* | quest_claims + reward_transactions | Link participant/quest; unique claim key; preserve claimed status/times | Reward ledger mapping required |
| Guild_Master.* | guilds | Legacy ID unique; preserve display/status/order | Source headers verified |
| Attendance_Event_Master.* | events | Preserve event ID/window/count-for-streak/status; QR token stored as protected hash | QR secret handling required |
| Attendance_Records.* | attendance_records + reward_transactions | Resolve participant/event; preserve base/streak/total as evidence; prevent re-award | Historical rule completeness unresolved |
| Attendance_Reward_Master.* | attendance_reward_rules | Preserve reward type/milestone/XP/status | Source headers verified |
| Strava_Athlete_Map.* | external identity mapping | Athlete ID to participant; conflicts quarantine | Mapping conflicts unresolved |
| Flutter activities/run sessions/location points/sync queue | activities/activity_gps_points/activity_sync_attempts | Import only approved historical artifacts; retain local status as provenance | Export availability unresolved |
| STRAVA_SYNC activities/sync/recovery/audit | integration_jobs/activity_sync_attempts/duplicate relations | Preserve source IDs, statuses, retry/recovery evidence where approved | Local SQLite only; no live DB accessed |
| Admin sessions/audit/config actions | admin_sessions/audit_events/configuration changes | Do not import active sessions; preserve approved audit history only | Deployed records unavailable |


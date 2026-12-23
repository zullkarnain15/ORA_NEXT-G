# Feature Parity Matrix

Classification values: RETAIN = preserve behavior with migration; REWRITE = implement the same behavior in the new stack; REPLACE = use a new mechanism with equivalent intent; REVIEW = evidence or product decision is still needed; DEPRECATE is intentionally unused because no feature has user approval for deprecation.

| Feature | Current implementation and evidence | Rules/data/API dependencies | PWA compatibility | Recommendation |
|---|---|---|---|---|
| Participant registration | No public registration flow found; Participants are managed in Sheets/admin paths. `Code.gs:122-131`; legacy Admin `backend-dev/AdminCode.gs` | NIK identity, status, nickname, guild/division | Form is compatible | REVIEW |
| NIK + PIN authentication | Apps Script `login`; Flutter validates and stores returned session. `Code.gs:307-319`; `auth_api.dart:15-41`; `auth_repository.dart:33-69` | Participants, PIN, active status, error codes | Compatible over HTTPS | REWRITE |
| Session management | Opaque session token and expiry are handled by Flutter; backend session validation is documented in the legacy Admin `SPRINT_00_AUDIT.md` | Session store, active participant, expiry | Compatible; storage/security policy required | REWRITE |
| Profile/nickname | Activation and update actions with validation and uniqueness errors. `auth_api.dart:44-88`; `Code.gs:316-319` | Participants, session, nickname constraints | Compatible | RETAIN |
| Division and guild | `Division_Guild`, optional `Guild_Master`, guild directory/summary/data actions. `Code.gs:196-205`; `Code.gs:336-351` | Participants, Guild_Master, activities/stats | Compatible | RETAIN |
| GPS activity tracking | Flutter tracking domain, browser `watchPosition`, native Android tracking bridge. `tracking_controller.dart`; `browser_tracking_capabilities.dart:10-99`; `android/.../TrackingService.kt` | Location points, run sessions/events, activity persistence | Foreground confirmed by API; background not equivalent | REWRITE |
| Manual activity import | Flutter share target, OCR/import inbox, temporary Apps Script payload bridge. `web/manifest.json`; `ora_service_worker.js`; `activity_import_bridge_api.dart` | Import tokens, payload cache, image/text/url, Activities | Android share target confirmed in manifest; iOS needs device test | RETAIN |
| Strava integration | Share/import path in Flutter; STRAVA_SYNC browser scraper and Apps Script delivery. Legacy STRAVA_SYNC and scraper projects | Strava session, activity IDs, Athlete map, ORA sync contract | Browser share compatible; scraping is not a PWA concern | REWRITE |
| Offline synchronization | Flutter SQLite activity store and sync queue. `activity_store.dart:71-172`; sync service files | Local activity IDs, sync status, server idempotency | IndexedDB/service worker can replace local store; conflict policy required | REWRITE |
| Activity validation | Apps Script validates activity payload and status; STRAVA_SYNC validates ORA payload. `Code.gs:437-592`; `ora.py:77-98` | IDs, timestamps, distance, status, participant mapping | Backend-only rules are portable | RETAIN |
| Duplicate prevention | Activity ID upsert in Apps Script; STRAVA_SYNC smart dedup and SQLite primary keys. `Code.gs:450-567`; `dedup.py:28-70`; `storage.py:35-92` | ActivityId, athlete/time/type/distance, sync records | Compatible if enforced server-side | RETAIN |
| XP and level calculations | Apps Script calculates activity and attendance XP and User_Stats. `Code.gs:3596-3605`; `Code.gs:171-185` | Config, activities, levels, attendance | Compatible | RETAIN |
| Quest definitions/progress/claims | Quest master, calculated progress, idempotent claims. `Code.gs:139-150`; `Code.gs:2994-3157`; `Code.gs:356-357` | Quest_Master, activities, stats, Quest_Claims | Compatible | RETAIN |
| Streak calculations | Activity and attendance streak functions. `Code.gs:2829-2874`; `Code.gs:3157` | Event date/time, CountForStreak, records/activities | Compatible | RETAIN |
| Leaderboards | Authenticated leaderboard and guild data actions. `Code.gs:344-351`; `Code.gs:4221` | User_Stats, guild/division, metric/date scope | Compatible | RETAIN |
| Guild statistics | Guild directory, summary, and guild data actions. `Code.gs:336-351` | Guild_Master, Participants, Activities/User_Stats | Compatible | RETAIN |
| Event management | Attendance event master and editor/admin helper functions. `Code.gs:206-217`; `Code.gs:2439-2501` | Attendance_Event_Master, QR token, timezone/window | Admin UI compatible; secure mutation path required | REVIEW |
| QR attendance | QR-gated attendance submission and scan gate in Flutter. `Code.gs:1753-1864`; `attendance_scan_gate.dart` | Event window, QR token, participant/session, records | Camera/QR APIs broadly available; device testing required | REWRITE |
| Attendance rewards | Attendance records contain base, streak bonus, total XP; reward master exists. `Code.gs:218-231` | Attendance_Reward_Master, User_Stats, records | Compatible | RETAIN |
| Admin Center | React/Vite app with typed API, role/permission UI, Apps Script backend-dev contract. Legacy Admin `src`; `backend-dev/Code.gs:368-391` | Admin sessions, roles, audit logs, all master/read data | Browser compatible | REWRITE |
| Configuration management | Active Config reads, cache invalidation, STRAVA_SYNC versioned settings | Config sheet, cache, optimistic versions | Compatible | RETAIN |
| Error handling/recovery | Standard Apps Script envelopes; Flutter maps backend errors; STRAVA_SYNC queue/retry/recovery/audit tables | Error codes, retry state, session expiry | Compatible, but offline UX needs design | RETAIN |
| Scheduled jobs | STRAVA_SYNC scheduler with supported intervals, Asia/Jakarta, TODAY_ONLY, bounded retry. `scheduler.py:9-33`, `:100-159` | SQLite settings/state, scraper, ORA queue | Server-side job; not browser background sync | REWRITE |
| Mascot and game presentation | Awan mascot and pixel UI assets/controllers. `ora_flutter/lib/features/mascot`; `ORA_ADMIN/public/assets` | Static assets and UI state | Compatible | RETAIN |
| iPhone shortcut link | Public `iphoneShortcut` action and Shortcut_Icloud header. `Code.gs:232-260`; `Code.gs:232-234` | Config/sheet link | Link is compatible; share behavior needs iOS testing | REVIEW |

No feature is classified DEPRECATE. Features marked REVIEW need source/runtime or product evidence before migration scope is fixed.

## Sprint 10 parity update (2026-12-23)

The Sprint 10 implementation closes the participant-facing parity items that
were previously marked REWRITE: the six approved participant screens now use
the legacy Flutter palette and local ORA pixel assets, Home exposes the
adventure stamp/latest activity/quest summaries, Quest supports legacy period
filters and normalized quest types including `GUILD_DISTANCE`, Run supports a
manual/offline flow plus an in-browser foreground timer, Guild exposes global
and guild scopes, and Profile exposes RPG stats plus the adventure log.

The Admin Center now exposes level, active configuration, and attendance reward
master data through a read-only, permission-checked endpoint in addition to
participant, import, mapping, activity, quest, event/QR, and audit workflows.
The legacy evidence remains the authority for formulas and screen structure;
see `D:\ORA-Development\ora_flutter\lib\core\theme\ora_theme.dart`,
`...\features\home\presentation\home_screen.dart`,
`...\features\quest\presentation\quest_screen.dart`, and
`...\features\run\presentation\run_screen.dart`.

Remaining REVIEW items are deliberately not silently reinterpreted: physical
device background GPS, iOS share/shortcut behavior, public asset/licensing
approval, and owner visual UAT still require runtime or owner evidence.

## Sprint 10.1 parity update (2026-12-23)

The Admin Center participant workflow now exposes all supported participant
statuses, including reactivation from `inactive` and `suspended`. The backend
revokes active participant sessions when a participant is deactivated while
preserving the participant identity, PIN credential, activities, XP, claims,
and attendance history. The lifecycle and login-after-reactivation behavior are
covered by synthetic API integration tests.

Quest and event administration now use the existing legacy quest types and
date-bearing fields. Admin users can type dates as `DD/MM/YYYY` and also use a
native calendar datepicker; event times use the browser's 24-hour time control.
Jakarta timestamps are sent to the existing FastAPI endpoints. The remaining
Sprint 10.1 management modules (full admin-user CRUD, level/XP mutations,
reports, attendance administration, and configuration writes) remain pending
and are not silently marked complete.


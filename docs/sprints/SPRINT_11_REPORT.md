# Sprint 11 - Legacy Data Migration & Reconciliation

Status: **APPLIED - UAT migration complete; source-stat discrepancies documented**

Date: 2026-12-23
Repository baseline: `e25ee3c`
Migration tooling commit: final Git commit containing this report update

## Execution result

The owner-approved workbook `ORA_Master_Data (3).xlsx` was migrated transactionally to the isolated VPS database `ora_next_g_dev`. The original workbook was not modified and was never committed to GitHub. Live STRAVA_SYNC delivery remains disabled and no production cutover was performed.

The controlled apply was repeatable: the migration was rerun against the same source batch after reconciliation-check corrections. No duplicate historical activities, claims, attendance records, XP opening balances, or reward transactions were created.

## Exact source, imported, pending, and quarantined counts

| Category | Counts |
|---|---|
| Source records | Participants 16; Guilds 9; Levels 6; Quests 8; Config 7; Activities 203; User Stats 11; Quest Claims 12; Events 3; Attendance rewards 2; Attendance records 1; Strava mappings 50 |
| Imported validated records | Participants 16; Guilds 9; Levels 6; Quests 8; Config 7; Activities 82; Quest Claims 12; Events 3; Attendance rules 2; Attendance records 1; Athlete Directory 50; mapped Strava athletes 2; hashed PIN credentials 16 |
| Pending mapping | 120 Strava activities retained in `strava_pending_activities` with `PENDING_MAPPING` and original source payload/reference; 48 Athlete Directory entries retained as `UNMAPPED` with no participant mapping |
| Quarantined | 1 activity with `UNKNOWN_ACTIVITY_SOURCE`, recorded in `migration_exceptions` as `QUARANTINED` |

The 120 pending activities had a non-empty legacy `SourceRef`, but none matched a participant NIK or an Athlete ID in the workbook. No participant mapping was invented. The 48 unmapped Athlete IDs were inserted into the directory only.

## Target verification

Post-migration counts: participants 19, participant credentials 19, activities 84, pending activities 120, Strava athletes 50, Strava mappings 2, migration exceptions 1, quest claims 15, attendance records 1, XP ledger entries 16, reward transactions 18, and admin credentials 1. Existing administrator accounts were preserved.

The `SYNTHETIC-NEW-001` participant was positively identified as an isolated UAT record with no dependent gameplay data and was removed together with its four related synthetic audit events. NIKs `001`, `002`, and `003` were left untouched because their ownership was ambiguous.

## Reconciliation

| Metric | Before apply | After apply | Difference |
|---|---:|---:|---:|
| XP balance total | 130 | 7,080 | +6,950 |
| Accepted activity count | 2 | 84 | +82 |
| Activity distance (km) | 10.000 | 941.511 | +931.511 |

All XP and level reconciliation checks matched after the utility flush fix. Six activity/distance checks are marked `SOURCE_DISCREPANCY`: three legacy `User_Stats` rows report more activity/distance than the `Activities` tab contains. These differences are in the source workbook itself, not target-side loss; they remain documented for owner review. The quarantined unknown-source activity is excluded from accepted target totals.

## Backup and rollback verification

- Backup: `/var/backups/ora-next-g/ora-dev-20261223T092243Z.dump`
- Size: 95,639 bytes
- SHA-256: `edec5adc0751abfb916d4737dc9e29961bac66724e4636fdee74b67ff152b2b9`
- Manual isolated restore: **PASS**, restored to a temporary database and verified Alembic revision `0004_owner_uat_consolidation`; temporary database was removed.
- The installed `ora-restore-check` helper still expects obsolete revision `0002_admin_strava_boundaries`, so its exit-1 result was not treated as a restore failure; the manual check used the actual current revision.

Rollback command:

```bash
sudo runuser -u postgres -- dropdb --if-exists ora_next_g_dev_recovery
sudo runuser -u postgres -- createdb ora_next_g_dev_recovery
sudo runuser -u postgres -- pg_restore --exit-on-error --no-owner \
  -d ora_next_g_dev_recovery /var/backups/ora-next-g/ora-dev-20261223T092243Z.dump
```

## Validation and safety

- Local migration utility tests: 3 passed.
- Ruff format and focused lint: passed.
- GitHub CI must pass on the final migration-tooling commit before this report is considered final.
- Temporary workbook, approval marker, script, and report files were removed from the VPS after execution.
- Participant access remains limited to the lab/UAT environment; no real participant data was imported and live STRAVA_SYNC delivery remains disabled.
- Context Mode doctor: operational checks passed; version update warning remains (2.2.17 -> 2.2.24).
- Ponytail FULL was used. UI/UX Pro Max was not used because this migration made no UI changes.

## Remaining risks

1. Six source-stat discrepancies require owner review if exact historical activity totals must be reconstructed from another legacy source.
2. The restore helper should be updated to accept the current Alembic revision before the next backup gate.
3. The 120 pending activities and 48 unmapped Athlete IDs require verified owner mapping before reconciliation; later reconciliation must preserve idempotency and must not award XP twice.

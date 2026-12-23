# Sprint 11 — Legacy Data Migration & Reconciliation

Status: **BLOCKED — owner-approved source export required**

Date: 2026-12-23
Repository baseline: `e25ee3c`; current migration tooling commit: `345dd02`.

## Migration status

The owner-provided workbook `ORA_Master_Data (3).xlsx` was validated locally. No participant or historical record was imported yet: the VPS database was not modified and no synthetic UAT cleanup was performed.

The workbook has the declared tabs plus a Guide tab. The dry-run found 169 quarantined rows: 120 activities without NIK, 48 Strava mappings without NIK, and 1 unknown activity source. These are not silently assigned.

## Prepared utility

`backend/scripts/migrate_legacy_data.py` now supports:

- `.xlsx` workbook or private CSV-tab directory input;
- source fingerprinting and required-header validation;
- duplicate, orphan, invalid date, invalid measure, guild-assignment, and level-threshold checks;
- sanitized preview/report output without NIK values, PINs, or raw rows;
- quarantine counts and reconciliation metadata;
- transactional, idempotent controlled apply with explicit approval marker, target URL, and PIN-hashing gate;
- historical activity import without replaying gameplay rewards;
- traceable `User_Stats` opening-balance ledger entries;
- deterministic source identities and duplicate-safe quest, attendance, and Strava records.

Apply is intentionally refused without a complete validated export and owner approval file containing `APPROVED_SPRINT_11_MIGRATION`.

## Source and reconciliation results

| Item | Result |
|---|---|
| Source snapshot date | 2026-12-23 (file metadata; owner export cutoff still not provided) |
| Export cutoff | NOT PROVIDED |
| Source record counts | Participants 16; Guilds 9; Levels 6; Quests 8; Config 7; Activities 203; User Stats 11; Claims 12; Events 3; Attendance rewards 2; Attendance records 1; Strava mappings 50 |
| Target record counts | Not changed |
| Distance reconciliation | NOT RUN |
| Duration reconciliation | NOT RUN |
| XP reconciliation | NOT RUN |
| Unresolved discrepancies | 169 quarantined source rows; approval/mapping required |
| Quarantined records | 169: 120 unmapped activities, 48 unmapped Strava mappings, 1 unknown activity source |
| Credential compatibility | 16 four-digit PIN cells detected; not read into logs or persisted; owner approval required before hashing |
| Live STRAVA_SYNC delivery | Remains disabled |

## Backup and rollback

No VPS migration write or cleanup occurred, therefore no migration-specific VPS backup was created. Existing deployment backup/rollback procedures remain unchanged. Before an approved apply, create and verify a complete PostgreSQL backup and attach its sanitized verification result to the migration approval record.

## Tests

- Migration utility validation tests: 2 passed.
- Utility syntax and Ruff checks: passed.
- Existing application regression suites were not repeated; application code was unchanged for this migration preparation.

## Required owner input

Provide the export cutoff and confirm whether the `PIN` column contains authorized plaintext four-digit PINs. Also approve the quarantine manifest or provide the missing NIK mappings for the 120 activities and 48 Strava mappings. Keep the workbook outside Git and do not upload it to GitHub.

## Sprint 12 requirements

After the export is provided: run validation/dry-run, review the sanitized preview and quarantine manifest, test against an isolated database, verify backup restore, obtain owner approval, then perform the controlled VPS import and reconciliation. Do not enable live STRAVA_SYNC or public production access during that process.

Tooling note: Context Mode doctor passed all operational checks, with only an available-version warning (2.2.17 → 2.2.24). Ponytail FULL was used; UI/UX Pro Max was not used because this sprint introduced no UI changes.

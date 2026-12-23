# Sprint 11 — Legacy Data Migration & Reconciliation

Status: **BLOCKED — owner-approved source export required**

Date: 2026-12-23
Repository baseline: `e25ee3c`

## Migration status

No real participant or historical record was imported. The required owner-authorized Google Sheets/Excel export was not present in the workspace, so the VPS database was not modified and no synthetic UAT cleanup was performed.

The legacy repositories and migration documents were inspected read-only. The source declarations confirm the expected tabs and headers, but the legacy audit explicitly records that row counts, values, credential representation, duplicates, and reconciliation baselines are not verified.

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
| Source snapshot date | NOT PROVIDED |
| Export cutoff | NOT PROVIDED |
| Source record counts | NOT VERIFIED |
| Target record counts | Not changed |
| Distance reconciliation | NOT RUN |
| Duration reconciliation | NOT RUN |
| XP reconciliation | NOT RUN |
| Unresolved discrepancies | BLOCKED pending export |
| Quarantined records | 0 from production data; synthetic utility tests only |
| Credential compatibility | NOT VERIFIED; no PINs read or persisted |
| Live STRAVA_SYNC delivery | Remains disabled |

## Backup and rollback

No VPS migration write or cleanup occurred, therefore no migration-specific VPS backup was created. Existing deployment backup/rollback procedures remain unchanged. Before an approved apply, create and verify a complete PostgreSQL backup and attach its sanitized verification result to the migration approval record.

## Tests

- Migration utility validation tests: 2 passed.
- Utility syntax and Ruff checks: passed.
- Existing application regression suites were not repeated; application code was unchanged for this migration preparation.

## Required owner input

Provide one private, read-only, complete workbook containing the declared tabs, or a private directory with one CSV per tab. Include the export timestamp/cutoff and confirm whether the `PIN` column contains authorized plaintext four-digit PINs or an incompatible representation. Keep the workbook outside Git and do not upload it to GitHub.

## Sprint 12 requirements

After the export is provided: run validation/dry-run, review the sanitized preview and quarantine manifest, test against an isolated database, verify backup restore, obtain owner approval, then perform the controlled VPS import and reconciliation. Do not enable live STRAVA_SYNC or public production access during that process.

Tooling note: Context Mode doctor passed all operational checks, with only an available-version warning (2.2.17 → 2.2.24). Ponytail FULL was used; UI/UX Pro Max was not used because this sprint introduced no UI changes.

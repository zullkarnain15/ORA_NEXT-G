# Backup and Recovery Plan

Design only; no backup, database, or VPS operation was executed.

## Backup policy

- Use PostgreSQL logical dumps for portable recovery and a documented physical/base-backup option when scale requires it.
- Encrypt backups before off-site transfer; keep encryption keys separate from backup storage.
- Keep only a small local staging window within the 50 GB budget; off-site storage is required for meaningful recovery.
- Include schema version, migration version, backup timestamp, source environment, and checksum in backup metadata.
- Do not place backup files, raw exports, or recovery logs in this public repository.

## Minimum recovery targets

RPO and RTO are unresolved until the owner defines pilot importance and off-site storage. The pilot must nevertheless demonstrate:

1. A successful backup creation and checksum.
2. Restore into an isolated non-production database.
3. Migration compatibility after restore.
4. Application health and representative read-only reconciliation.
5. Documented failure and rollback steps.

## Replacement VPS procedure

Provision a replacement host, verify OS/network/security baseline, restore the latest verified backup into isolation, apply migrations, configure secrets out-of-band, validate health and reconciliation, then switch DNS only after approval. Keep the old host available until recovery acceptance is signed off.


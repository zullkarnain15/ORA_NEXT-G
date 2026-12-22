# Migration Blueprint

Design only. No export, import, migration job, or production access occurred.

## Pipeline

1. **Export** approved sanitized or controlled source data from each legacy source.
2. **Snapshot** immutable files with batch ID, source version, export timestamp, schema fingerprint, and checksum.
3. **Validate** headers, encodings, required keys, dates, units, duplicate keys, and referential candidates.
4. **Normalize** identifiers, whitespace, status values, timestamps, timezone/date keys, units, and source enums without changing source snapshots.
5. **Map** legacy records to target keys using deterministic rules; unresolved identity matches go to quarantine.
6. **Detect** duplicate activities, claims, attendance, and conflicting mappings.
7. **Load** into an isolated target database in dependency order using idempotent batch/source keys.
8. **Reconcile** counts, totals, relationships, XP, rewards, quests, guilds, and exceptions.
9. **Quarantine** invalid/unmapped/conflicting rows with source reference and reason; never silently discard.
10. **Rehearse cutover** from a fresh snapshot and measure duration/recovery.
11. **Final sync/cutover** only after owner approval, zero unexplained differences, backup verification, and a defined read-only freeze window.
12. **Rollback** by keeping legacy read-only, restoring target backup, and reverting routing/feature flags; do not reverse-apply destructive mutations.

## Idempotency

Every batch has a stable batch ID and source snapshot checksum. Every source row has a source entity/key pair. Re-running a batch must yield the same target records and exception set, or a deliberate versioned correction with audit evidence.

## Cutover gates

No unexplained reconciliation differences, no unresolved critical identity conflicts, no duplicate reward keys, verified backups/restores, approved security review, and documented rollback rehearsal.


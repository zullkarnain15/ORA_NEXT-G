# Migration Reconciliation Plan

## Required metrics

Compare source snapshot, target load, and exception/quarantine counts for:

- Total, active, inactive, and status-unknown participants.
- Activities overall and per participant, by source/status/date range.
- Total distance and duration overall and per participant.
- XP totals, current levels, level distribution, and opening balances per participant.
- Quest definitions, active periods, completions, claims, and reward totals.
- Guild membership and guild statistics.
- Event counts, attendance records, streak inclusion, and attendance rewards.
- Duplicate activity relations, duplicate claims/attendance, orphaned records, unmapped identities, and migration exceptions.

## Comparison rules

- Use exact equality for identifiers, counts, claim keys, attendance keys, and ledger business keys.
- Use fixed decimal tolerance only for explicitly numeric conversions such as distance/pace; tolerance must be approved before execution.
- Compare timestamps after documented timezone normalization and retain source values for investigation.
- Derived stats must be recomputed from the agreed authority and compared to imported projections.
- Every difference gets a category: expected transformation, source defect, target defect, unresolved mapping, or unexplained.

## Acceptance gate

Production cutover requires zero unexplained differences and zero unresolved critical identity/reward conflicts. Exceptions may remain only when explicitly approved, quarantined, visible in reports, and excluded from reward-triggering paths.

## Evidence package

Each migration batch must produce checksums, schema fingerprints, row counts, metric comparisons, exception CSV/JSON kept outside the public repository, and an approval record. No fabricated baseline count is permitted.


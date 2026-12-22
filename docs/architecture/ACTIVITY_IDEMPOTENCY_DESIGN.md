# Activity Idempotency and Duplicate Prevention

## Identity

The target activity identity is `(source_system, source_activity_id)` where available. A client-generated `idempotency_key` identifies a submission attempt. These are different: the source activity ID prevents duplicate facts; the idempotency key prevents duplicate request effects.

## Ingestion sequence

1. Authenticate and authorize the caller.
2. Validate participant ownership, source, ID, units, timestamps, and bounds.
3. Look up idempotency key and return the retained outcome if already completed.
4. Upsert the activity under the unique source identity.
5. Record `NEW`, `DUPLICATE`, `UNMAPPED`, or `INVALID` outcome in the same transaction.
6. Evaluate rewards only if the activity is newly accepted and reward eligibility is not already recorded.
7. Commit activity, ingestion result, and any ledger entries atomically.

## Duplicate classes

- Exact source-ID duplicate: return `DUPLICATE`, no new reward.
- Same request retry: return the original request outcome.
- Suspected smart duplicate with different IDs: quarantine/flag for review using athlete/type/time/distance evidence; do not silently merge.
- Conflicting canonical records: retain both source facts, create a duplicate relation, and require reconciliation.

## Compatibility

Existing Flutter sync marks local items synced only after terminal `SAVED` or `DUPLICATE` acknowledgment. STRAVA_SYNC already uses activity IDs, queue statuses, retries, and duplicate relations. The new endpoint must preserve those semantics while adding an explicit idempotency response.


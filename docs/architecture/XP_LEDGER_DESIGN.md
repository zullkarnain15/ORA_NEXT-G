# XP Ledger Design

## Decision

Use an append-only XP/reward ledger as the authoritative record for new target-system XP transactions. `xp_balances` and level fields are projections for fast reads, not the only history.

## Ledger entry

Proposed fields: `id`, `participant_id`, `entry_type`, `source_entity`, `source_id`, `business_key`, `xp_delta`, `rule_version`, `occurred_at`, `created_at`, `created_by`, and optional `metadata` with redacted operational context.

`business_key` is unique. Examples include an activity reward key, quest claim key, attendance reward key, or approved adjustment key. Negative corrections are compensating entries.

## Historical opening balance

The legacy audit confirms totals and derived stats exist, but does not prove complete historical XP transaction detail. Therefore:

- Do not recompute historical XP during migration by replaying every activity unless a reconciliation proves the rule inputs and outcomes are complete.
- Import a verified `historical_opening_balance` ledger entry per participant when only a trusted total is available.
- Preserve legacy TotalXP, CurrentLevel, quest claims, attendance rewards, and historical activities as source-linked evidence.
- Mark opening balances with source snapshot, migration batch, confidence, and reconciliation status.
- New post-cutover XP must use normal ledger rules and must never re-trigger imported historical rewards.

## Reconciliation

For each participant, compare `opening_balance + post-import ledger deltas` with the approved legacy TotalXP. Differences are quarantined; they are not silently corrected. Level and leaderboard projections are rebuilt from the agreed authoritative balance and compared to legacy values.


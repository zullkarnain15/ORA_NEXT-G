# Sprint 0.4 Report — Database & Migration Blueprint

Date: 2026-12-22  
Status: PARTIAL

## Completed

- Reviewed Sprint 0.2 audit, Sprint 0.3 infrastructure plan, Sprint 0.3.1 VPS findings, and existing ADRs.
- Used CodeGraph to verify targeted legacy activity-sync, local-store, STRAVA_SYNC, and Admin contracts.
- Proposed a normalized PostgreSQL canonical model with identity, organization, activity, gamification, attendance, administration, integration, and migration domains.
- Defined integrity constraints, transaction boundaries, idempotency keys, duplicate protection, offline sync states, and append-only XP/reward ledger behavior.
- Documented the historical XP opening-balance strategy without recalculating or re-awarding legacy history.
- Defined STRAVA_SYNC compatibility ingestion, repeatable migration stages, source-to-target mappings, and reconciliation gates.
- Addressed the measured 2 vCPU, 1,967 MB RAM, 1.9 GB swap, and 50 GB storage VPS constraints.
- Kept all work design-only: no database, migration, API, Google Sheet, VPS, or legacy source changes.

## Evidence boundary

Legacy headers and source behavior are documented from local code and prior audit evidence. Live row counts, data distributions, deployed credential-hash formats, complete XP transaction history, and export availability remain unresolved. No baseline counts or performance capacity claims were fabricated.

## Acceptance status

- Accessible legacy entities inventoried: PASS at source/schema level; live volumes unresolved.
- Canonical schema, relationships, integrity, idempotency, and historical XP strategy: PASS at design level.
- Source-to-target mappings: PASS where source evidence exists; unresolved fields are marked.
- Reconciliation criteria: PASS; requires zero unexplained differences before cutover.
- VPS constraints addressed: PASS using measured Sprint 0.3.1 baseline.
- CodeGraph refreshed: PASS; documentation-only target index is up to date.
- Ponytail FULL applied: PASS.
- Context Mode operational: PASS with existing version-update warning.
- Public repository security scan: PASS; staged blueprint content contains no secrets, PII, local paths, or raw infrastructure details.
- Documentation commit/push and clean working tree: PASS after the final publication gate.

## Why PARTIAL

The blueprint cannot be considered migration-ready until sanitized source exports, identity mappings, XP/reward evidence, credential compatibility, and approved reconciliation tolerances are available. No implementation or migration execution is authorized by this sprint.

## Required approval gates

1. Approve the PostgreSQL canonical-target ADR.
2. Approve sanitized export scope and retention.
3. Approve the historical XP opening-balance policy.
4. Approve credential migration/reset handling.
5. Approve reconciliation thresholds and cutover/rollback criteria.


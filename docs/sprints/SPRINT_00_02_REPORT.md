# Sprint 0.2 Report — Legacy ORA Source Code Audit

Date: 2026-12-22
Status: PARTIAL

## Completed

- Verified local legacy locations for ORA Flutter/Android/Web, Apps Script backend, ORA Admin, STRAVA_SYNC, and two Strava scraper repositories.
- Queried available CodeGraph indexes and initialized a local-only CodeGraph index for this repository.
- Verified Context Mode operational status: all checks passed except an update warning; version `2.2.17` has `2.2.23` available.
- Applied Ponytail FULL workflow and added mandatory tooling/audit instructions to `AGENTS.md`.
- Reviewed Sprint 0.1 documentation and Git state.
- Completed feature parity, business-rule, data dictionary, API, PWA compatibility, Strava integration, Admin integration, and migration-risk deliverables.
- Kept legacy projects read-only and did not access live services, production data, credentials, runtime databases, or `.env.local`.

## Evidence boundary

Findings are based on local source, tests, and existing project documentation. The Apps Script and Google Sheet schemas are code-declared logical schemas, not live schema exports. No claim is made about current production rows, deployment versions, live configuration values, or physical-device behavior.

## Acceptance status

- Legacy project locations verified: PASS for local locations; separate native Android repository and live deployments are NOT VERIFIED.
- Accessible applications audited: PASS for source-level audit.
- Feature parity matrix: PASS, with REVIEW classifications where evidence or product decisions are missing.
- Business rules, schemas, API contracts, and PWA limitations: PASS at source-evidence level.
- Missing evidence and unresolved decisions: documented.
- Tooling status: PASS with Context Mode update warning.
- Local commit and clean working tree: pending final commit verification in this sprint.

## Why status is PARTIAL

Essential evidence remains unavailable: sanitized Sheet exports, deployed Apps Script versions, production-safe fixtures, and physical Android/iOS tests. The project must not proceed to data migration or production parity claims until those gaps are closed.

## Recommended next steps

1. Obtain approved sanitized exports and define identity/reconciliation rules.
2. Build a read-only source-to-target data map and invariant test fixtures.
3. Decide whether STRAVA_SYNC is retained behind a compatibility boundary or rewritten.
4. Validate GPS, camera/QR, share, installability, storage, and lock-screen behavior on physical devices.
5. Resolve authentication, admin roles, offline conflict, and exactly-once reward/delivery decisions before implementation.


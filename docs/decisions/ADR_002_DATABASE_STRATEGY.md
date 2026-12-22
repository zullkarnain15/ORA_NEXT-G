# ADR-002 — PostgreSQL as Canonical ORA Data Store

Status: Proposed  
Date: 2026-12-22

## Context

Legacy ORA uses Google Sheets/Apps Script, Flutter local stores, STRAVA_SYNC SQLite, and an Admin contract. Historical activities, XP, quests, attendance, rewards, and identity mappings must be preserved. The measured pilot VPS has 2 vCPU, 1,967 MB RAM, 1.9 GB swap, and 50 GB storage.

## Decision

Use one local PostgreSQL instance as the canonical target after a successful, reconciled migration and owner-approved cutover. Keep immutable source snapshots and migration evidence outside the public repository. Use an append-only XP/reward ledger, structural uniqueness, transaction boundaries, and idempotent import batches.

## Rationale

PostgreSQL provides relational constraints, transactions, indexing, and local deployment suitable for the measured pilot. A single instance is simpler and lower overhead than distributed storage. The design avoids speculative services and keeps STRAVA_SYNC external during the pilot.

## Consequences

Positive: strong identity/relationship integrity, transactional reward protection, queryable history, and a clear migration authority.  
Negative: backup/restore and schema migration discipline are mandatory; 2 GB RAM requires conservative configuration and benchmarking.

## Revisit triggers

Revisit after measured memory/disk/latency pressure, verified data volumes, recovery tests, or requirements for high availability/read replicas that exceed the pilot design.


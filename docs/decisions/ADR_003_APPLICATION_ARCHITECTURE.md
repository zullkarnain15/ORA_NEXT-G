# ADR-003 — Modular Monolith and Same-Origin PWA

Status: Approved by project owner for Sprint 1 implementation
Date: 2026-12-22

## Decision

Implement ORA_NEXT-G as a React/TypeScript/Vite PWA and Admin Center served by Nginx, backed by one FastAPI modular monolith and local PostgreSQL. Use domain modules with explicit service/repository boundaries, IndexedDB for offline queue state, native systemd deployment, and a versioned `/api/v1/` contract.

## Sprint 1 approval record

On 2026-12-22, the project owner explicitly approved ADR-003 for local application development, dependency installation, application scaffolding, automated testing, and GitHub CI configuration. The approval excludes VPS changes, production deployment, database provisioning, credential migration, live-data operations, and legacy source modification.

## Rationale

This consolidates verified legacy domains without introducing microservices or resident infrastructure unsupported by the measured 2 vCPU/approximately 2 GB RAM pilot. Same-origin routing simplifies security and deployment. PostgreSQL constraints and the XP ledger protect identity, history, and rewards.

## Consequences

Positive: simple operations, low overhead, clear transaction ownership, early working slices, and future extraction points if measured. Negative: one backend release unit and disciplined module boundaries are required; background browser capabilities remain device-dependent.

## Remaining approval boundaries

VPS changes, production deployment, database provisioning, credential migration, live-data operations, legacy source modification, and production cutover still require separate authorization.

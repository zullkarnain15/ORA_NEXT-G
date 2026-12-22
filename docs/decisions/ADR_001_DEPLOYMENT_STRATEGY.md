# ADR-001 — Pilot Deployment Strategy

Status: Proposed
Date: 2026-12-22

## Context

The pilot target is user-reported as 2 vCPU, 2 GB RAM, and 50 GB storage on Ubuntu 24.04 LTS. The project prioritizes low memory use, simple operations, data integrity, and future migration. No authorized SSH assessment has verified the host.

## Decision

Prefer native systemd deployment for the pilot: Nginx serves static frontend/Admin artifacts, one FastAPI worker runs as a non-root service, and PostgreSQL remains local-only. Keep STRAVA_SYNC on ROG Phone 6/Termux during the pilot.

## Rationale

This has fewer resident components and less disk overhead than Docker Compose on a 2 GB host. It also matches Ubuntu-native service management and makes the public attack surface straightforward. The decision is provisional and must be revisited if measured dependency isolation, release repeatability, or rollback needs justify containers.

## Consequences

Positive: low overhead, simple firewall model, direct systemd health/restart behavior.
Negative: host package management and deployment automation require discipline; reproducibility is weaker than a container image.

## Revisit triggers

Change this decision after measured memory pressure, repeated dependency drift, failed rollback, multi-service growth, or a move to a larger organization-managed host.


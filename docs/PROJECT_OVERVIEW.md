# Project Overview

## Objective

Migrate the existing ORA ecosystem from Flutter, Google Apps Script, and Google Sheets into a standalone, mobile-first PWA hosted on a Linux VPS. This is a migration and modernization project, not a rewrite of business behavior.

## Scope

In scope: preserve current participant, activity, XP, level, quest, attendance, and reward behavior; establish a maintainable monorepo; validate the proposed stack; define a controlled migration; and deploy with low operational overhead.

Out of scope for Sprint 0.1: application features, React/FastAPI scaffolding, PostgreSQL installation, VPS access, remote repository creation, and production-data access.

## Success principles

Correctness and historical preservation come first. Every migration step must be repeatable, auditable, reversible where practical, and validated with regression tests. Credentials and production data must remain isolated.

## Initial architecture direction

The proposed system is a monorepo with a React/TypeScript PWA frontend, a Python/FastAPI API, PostgreSQL persistence, and Nginx on Ubuntu as the production edge. The direction is provisional until Sprint 0 validation confirms operational fit and migration constraints.


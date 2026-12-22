# ORA_NEXT-G Database Development Guide

All commands below are Windows-compatible and target only the disposable local cluster created by `setup-local-db.ps1`. Never point them at a production or shared database.

## Prerequisites

Run the project setup once:

```powershell
.\scripts\setup-dev.ps1
```

PostgreSQL 17.10 is supported locally. The setup script creates a separate cluster at ignored path `tmp\sprint2-pg`, binds it to `127.0.0.1:55432`, creates `ora_next_g_dev` and `ora_next_g_test`, and writes generated credentials only to ignored `backend\.env.local` and `backend\.env.test` files. It does not modify the existing PostgreSQL Windows service.

```powershell
.\scripts\setup-local-db.ps1
```

## Migrations

Apply the current schema and inspect status:

```powershell
.\scripts\migrate.ps1 -Command upgrade
.\scripts\db-status.ps1
.\scripts\migrate.ps1 -Command heads
```

The normal path is Alembic; SQLAlchemy `create_all` is not used for production-style setup. The current revision is `0001_initial_schema`.

## Synthetic fixtures and tests

```powershell
.\scripts\load-synthetic-fixtures.ps1
.\scripts\run-db-tests.ps1
.\scripts\test.ps1 -IncludeDatabase
```

The integration tests require PostgreSQL and never substitute SQLite. They verify migration state, connection access, foreign keys, check constraints, duplicate activity/claim/attendance/XP/reward prevention, transaction rollback, and repeatable synthetic fixtures.

## Disposable reset

Reset is intentionally limited to named disposable databases and requires an explicit switch:

```powershell
.\scripts\reset-disposable-db.ps1 -DatabaseName ora_next_g_test -ConfirmReset
.\scripts\run-db-tests.ps1
```

The script verifies the known cluster data directory and refuses arbitrary database names, ports, or paths. It does not reset `ora_next_g_dev`, the installed PostgreSQL service, or any external database.

## Environment safety

Use `backend\.env.example` as a placeholder template only. Actual URLs belong in ignored local files or process environment variables. Before committing, verify that no `.env`, database directory, generated report, password, or connection string with real credentials is staged.

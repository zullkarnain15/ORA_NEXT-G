# ORA_NEXT-G Database Implementation

Status: implemented Sprint 2 foundation; domain workflows remain deferred.

## Runtime boundary

The backend uses synchronous SQLAlchemy 2.x access through `backend/app/database.py`:

- `ORA_DATABASE_URL` is required for database access and must use `postgresql+psycopg://`.
- Engines use `pool_pre_ping`, a pool of two connections, one overflow connection, a five-second pool timeout, and a five-second PostgreSQL connection timeout.
- `get_db_session()` owns session close and rolls back unhandled exceptions. Business services are responsible for explicit commits.
- Database exceptions are converted to a sanitized readiness state; credentials, SQL, hostnames, and driver details are not returned by `/api/v1/ready`.
- `GET /api/v1/health` remains independent of PostgreSQL. `GET /api/v1/ready` is ready only when connectivity succeeds and Alembic revision `0001_initial_schema` is present.

## Implemented tables

The initial migration implements the 31 schema tables below, plus Alembic's `alembic_version` table:

| Domain | Tables |
|---|---|
| Identity and organization | `participants`, `participant_credentials`, `participant_sessions`, `divisions`, `guilds`, `participant_memberships` |
| Configuration and quests | `configurations`, `levels`, `quests`, `quest_claims` |
| Activities | `activities`, `activity_gps_points`, `activity_import_batches`, `activity_sync_attempts`, `activity_duplicate_relations` |
| XP and rewards | `xp_ledger`, `xp_balances`, `streak_facts`, `reward_transactions` |
| Events and attendance | `events`, `attendance_records`, `attendance_reward_rules` |
| Administration | `admin_roles`, `admin_permissions`, `admin_role_permissions`, `admin_sessions`, `audit_events` |
| Operations | `integration_jobs`, `migration_batches`, `migration_exceptions`, `reconciliation_results` |

The authoritative model definitions are in `backend/app/models.py`. The reviewable migration is `backend/migrations/versions/ebc3786ea306_initial_schema.py`, with revision identifier `0001_initial_schema`.

## Integrity implemented

- UUID internal identifiers and separate opaque participant public IDs.
- Unique participant NIK, source activity identity, request idempotency keys, quest claim periods, event attendance, XP ledger business keys, reward business keys, and migration source keys.
- Foreign keys use restrictive deletion for historical facts.
- Non-negative activity duration/distance, reward values, quest targets, and XP balance.
- Ordered activity, quest, and event timestamps.
- Latitude/longitude range checks and unique GPS sequence per activity.
- Timezone-aware timestamps; distance is decimal kilometers with three fractional digits; duration is integer seconds; pace is decimal seconds per kilometer with two fractional digits.

These are database invariants. Authentication policy, reward eligibility, activity validation, quest evaluation, and reconciliation policy remain application-level decisions for later sprints.

## XP ledger boundary

`xp_ledger` and `reward_transactions` are append-only structures with unique business keys. Negative corrections are representable as compensating entries. `xp_balances` is a derived projection and is not an authority for historical reconstruction. No XP formulas, automatic reward distribution, or historical replay were implemented.

## Synthetic fixtures

`backend/app/fixtures.py` loads deterministic artificial participants, division, guild, membership, levels, quest, activities, GPS point, import batch, sync attempt, duplicate relation, claim, event, attendance, attendance rule, XP ledger, balance, and reward records. All identifiers and names are synthetic and the loader is repeatable by stable UUIDs and business keys.

## Deferred decisions

Legacy PIN hash compatibility and credential migration remain Sprint 4 gates. Historical XP transaction completeness and opening-balance reconciliation require approved sanitized exports. Exact source volumes, null rates, retention periods, partitioning, and index tuning require measured pilot data. Balance locking/update services, complete authentication, domain workflows, and external integrations are not part of this foundation.

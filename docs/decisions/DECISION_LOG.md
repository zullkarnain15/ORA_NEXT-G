# Decision Log

## D-0001 — Use a monorepo

Status: proposed

The project will organize frontend, backend, database, infrastructure, migration, scripts, tests, and documentation in one repository to keep migration contracts and release changes together.

## D-0002 — Proposed stack is provisional

Status: open

React/TypeScript/Vite, Tailwind, FastAPI, PostgreSQL, PWA, Ubuntu, and Nginx are the starting proposal. Sprint 0 audit and resource validation must confirm or revise it.

## D-0003 — Preserve source behavior and history

Status: accepted principle

Migration must preserve business behavior and historical records. No destructive cleanup or silent reinterpretation of source data is allowed.

## Open decisions

- Source-system audit scope, owners, and access method.
- Canonical data model and identity matching strategy.
- Authentication and authorization model.
- Offline behavior and sync/conflict rules.
- VPS size, backup/restore, monitoring, and deployment strategy.
- CI provider and branch/release policy.
- Data import tooling, reconciliation thresholds, and rollback procedure.
- Licensing, privacy, retention, and operational requirements.

## D-0004 — Pilot deployment target

Status: proposed; specifications user-reported and not independently verified

The pilot target is a SumoPod VPS with 2 vCPU, 2 GB RAM, 50 GB storage, Ubuntu 24.04 LTS, and `lab-ora.web.id`. The 50 GB storage figure is the current project capacity. It must be verified through an authorized read-only SSH assessment before provisioning.

## D-0005 — Initial deployment model

Status: proposed

Use native Ubuntu systemd services for the single FastAPI worker and PostgreSQL, with Nginx serving the static PWA and reverse-proxying `/api/`. This minimizes resident memory and operational components for the 2 GB pilot. Docker Compose remains a fallback if measured dependency isolation or repeatability justifies its overhead.

## D-0006 — Same-origin routing

Status: proposed; DNS verified, web/TLS pending provisioning

Route the participant PWA at `/`, Admin Center at `/admin/`, and API at `/api/` on `https://lab-ora.web.id`. DNS ownership and the VPS target are verified; Nginx configuration and certificate issuance remain provisioning actions requiring approval.

## D-0007 — VPS assessment result

Status: verified read-only baseline; provisioning still blocked pending approval

The authorized assessment measured 2 vCPU, 1,967 MB RAM, 1.9 GB unused swap, and a 50 GB ext4 root filesystem with 5.3 GB used. Ubuntu 24.04 is present. Nginx, PostgreSQL, Docker, and Node.js are not installed. The host timezone is `Asia/Shanghai`, so timezone configuration remains a required provisioning decision for the planned `Asia/Jakarta` operation.

## D-0008 — PostgreSQL canonical target

Status: proposed; owner approval and migration evidence required

Use one local PostgreSQL instance as the canonical ORA_NEXT-G store only after a repeatable, reconciled migration and approved cutover. Use immutable source snapshots, an append-only XP/reward ledger, unique business keys, and idempotent migration batches. Do not create the database in Sprint 0.4.

## D-0009 — DNS readiness

Status: verified DNS; web/TLS pending provisioning

`lab-ora.web.id` resolves consistently through Google DNS, Cloudflare DNS, the Sumopod authoritative nameservers, and the local workstation. The A record matches the authorized VPS SSH target. No AAAA record is present. No DNS mutation or certificate issuance was performed.

## D-0010 — Sprint 1 implementation authorization

Status: approved by project owner

The owner approved ADR-003 for local development, dependency installation, application scaffolding, automated testing, and GitHub CI configuration on 2026-12-22. This does not authorize VPS changes, production deployment, database provisioning, credential migration, live-data operations, or legacy source modification.

## D-0011 — Permanent ORA_NEXT-G visual identity

Status: approved by project owner

All future frontend work uses SNES 16-bit pixel art, retro RPG adventure styling, original ORA branding/assets, classic RPG gamification, lightweight pixel-sprite animation, and a modern mobile-first accessible PWA. Sprint 10 reaffirmed the exact legacy Flutter token palette in `design-system/ora_next-g/MASTER.md`; the earlier bright token list is superseded. Changing this identity requires explicit owner approval.

## D-0012 — Sprint 2 local database foundation

Status: implemented locally; production deployment and cutover remain unauthorized

Use synchronous SQLAlchemy 2.x with psycopg and Alembic against PostgreSQL. Development and test databases are isolated on a disposable localhost cluster, use separate roles, and keep credentials in ignored local environment files. The application is ready only when the database connection and Alembic revision `0001_initial_schema` are both available. No production database, legacy data, or migration job is included in this decision.


## D-0013 ? Sprint 3A approved visual baseline

Status: approved by project owner on 2026-12-22.

The revised Login, Home, Quest, Run, Guild, and Profile prototype is the Sprint 3B visual reference. Preserve the original ORA green `#0E2118`, raised navigation `#163828`, original OTO Runners Adventure logo, Awan, icons, typography, layout, and gold accents. Red is reserved for danger and errors. Original assets remain private until redistribution is approved.

## D-0014 — Sprint 10 legacy visual and gameplay parity

Status: accepted by Sprint 10 implementation scope on 2026-12-23

The legacy Flutter ORA theme and screen structure remain authoritative. The
participant application uses the exact legacy forest/cream/gold token set and
authorized local pixel assets; the previous bright prototype palette is not a
source of truth. Quest type aliases and progression calculations must map to
verified legacy behavior, and guild-distance progress is calculated from
accepted activities of current active guild members. Admin master data is
inspectable through a server-side permission-checked read-only endpoint.
Physical device GPS/background behavior, public asset redistribution, and
owner visual UAT remain explicit acceptance gates rather than assumptions.

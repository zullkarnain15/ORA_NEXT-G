# Backend Architecture

## Modular monolith modules

| Module | Owns | Must not own |
|---|---|---|
| `auth` | participant/admin authentication, sessions, rate limits | UI decisions |
| `participants` | identity, profiles, memberships | reward calculations |
| `organization` | divisions, guilds, membership history | credential storage |
| `activities` | validation, persistence, history, duplicate relations | direct XP mutation |
| `gamification` | levels, quests, progress, streak projections | transport concerns |
| `rewards` | XP/reward ledger, balances, adjustments | browser state |
| `events` | events, QR validation, attendance, attendance rewards | admin UI |
| `admin` | role checks, admin queries/mutations, audit intent | bypassing domain services |
| `integrations` | STRAVA_SYNC adapter, external request auth/status | direct unvalidated writes |
| `configuration` | versioned settings and cache policy | secrets in responses |
| `audit` | safe audit events and reconciliation evidence | raw credentials/payloads |

## Dependency direction

Transport -> application services -> domain policies -> repositories. Integrations call application services through typed commands. Domain modules do not import FastAPI, browser, or vendor-specific code. Shared primitives are limited to identifiers, clock, error envelope, and transaction interfaces.

## Error boundaries

Use stable error codes with safe messages and request IDs. Validation errors are 4xx; authentication/authorization failures do not reveal identity details; conflicts return retry/reconciliation guidance; unexpected errors are generic and logged with redacted context. Health is liveness; readiness includes database connectivity and migration compatibility.

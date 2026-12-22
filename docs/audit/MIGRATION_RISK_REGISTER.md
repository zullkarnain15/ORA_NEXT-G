# Migration Risk Register

| ID | Risk | Evidence/impact | Severity | Mitigation / gate |
|---|---|---|---|---|
| R-01 | No live or sanitized data export | Sheet headers are code-declared; row counts/nulls/duplicates unknown | Critical | Obtain approved sanitized export and reconciliation baseline |
| R-02 | Identity mismatch | NIK is the logical participant key; Strava athlete mapping is separate | Critical | Freeze identity mapping, validate one-to-one exceptions, preserve NIK |
| R-03 | Reward duplication | Activities, quest claims, attendance rewards, and stats have separate paths | Critical | Define transaction/idempotency keys; replay regression suite |
| R-04 | Derived stats drift | User_Stats is aggregated from activities/attendance | High | Rebuild from immutable history and compare before/after |
| R-05 | Unknown transport outcome | ORA delivery response can be lost after remote write | High | Add idempotency/reconciliation protocol before production writes |
| R-06 | Background GPS regression | Flutter native service is stronger than browser lifecycle guarantees | High | Device testing and explicit fallback/manual import flow |
| R-07 | Offline conflict loss | Native SQLite queue has no target conflict policy yet | High | Define sync state machine, retry, conflict, and user recovery rules |
| R-08 | Security boundary collapse | Participant auth, admin auth, and ORA sync secrets are separate | Critical | Separate credentials/roles, never expose PINs/secrets, audit access |
| R-09 | Timezone drift | Attendance and scheduler explicitly use Asia/Jakarta; activities include device/UTC fields | High | Store UTC plus source timezone/date keys and test DST/locale cases |
| R-10 | Cache staleness | Apps Script uses master/read caches and on-edit invalidation | Medium | Replace with explicit cache invalidation/versioning and tests |
| R-11 | Legacy source divergence | Two legacy Strava scraper source copies exist | High | Select canonical revision using Git history and test evidence |
| R-12 | Admin contract drift | Admin frontend, backend-dev Apps Script, and STRAVA_SYNC contracts are separate | High | Generate/validate contract fixtures against all clients |
| R-13 | Missing physical-device evidence | Camera, share, notifications, wake lock, background tracking untested | High | Test matrix on representative Android/iOS devices |
| R-14 | Production configuration exposure | Legacy repositories contain local env/config paths | Critical | Keep legacy read-only, never copy secrets, use target secret manager |
| R-15 | Historical data loss | Activities, rewards, attendance, quest claims, and stats are all migration-critical | Critical | Immutable export, checksums, dry-run import, rollback, reconciliation |

## Explicit unresolved decisions

- Whether STRAVA_SYNC remains a compatibility service or is replaced by a server-side worker.
- Whether exact User_Stats values are authoritative or always rebuilt from source history.
- Canonical identity and mapping rules for athlete-to-NIK conflicts.
- Browser fallback for background GPS and offline sync.
- Admin role model and production deployment boundary.
- Sanitized data format, retention, and reconciliation thresholds.

## Sprint 0.4 database risks

| ID | Risk | Impact | Mitigation / gate |
|---|---|---|---|
| R-16 | Legacy XP transaction detail is incomplete | Replaying history could double-award or drift totals | Use verified opening balances plus ledger evidence; no unapproved recalculation |
| R-17 | PIN hash compatibility is unknown | Users may be unable to authenticate after cutover | Test hash format in isolation or use controlled credential reset; never import plaintext |
| R-18 | User_Stats may be derived and stale | Imported totals may disagree with activity history | Treat as projection/evidence; reconcile before choosing authority |
| R-19 | Source volumes are unknown | 2 GB/50 GB planning may be insufficient | Obtain sanitized counts and measure target load before cutover |
| R-20 | External retry can have unknown outcome | Duplicate activity or reward risk | Stable idempotency keys, retained outcomes, status reconciliation |
| R-21 | Offline browser storage can be evicted | Unsent activities may be lost | Acknowledge server state, warn users, retain manual import fallback |
| R-22 | Timezone mismatch on VPS | Attendance/streak/scheduler dates can drift | Resolve timezone before provisioning and preserve source timezone/date evidence |

## Sprint 0.5 gate classification

The following gates are architecture-level controls for the implementation roadmap. They do not claim that the underlying evidence already exists.

| Gate | Current status | Blocking evidence or action |
|---|---|---|
| Architecture approval | Pending owner approval | Approve ADR-003 and the finalized planning stack |
| Synthetic implementation | Ready | Build the foundation only after approval; no live data required |
| Identity and credential compatibility | Blocked | Verify legacy hash compatibility or approve controlled credential reset |
| Historical migration | Blocked | Obtain approved sanitized export, counts, checksums, and reconciliation baseline |
| Reward/statistics authority | Blocked | Resolve opening balances, XP ledger evidence, and User_Stats authority |
| PWA device capability | Open | Complete physical Android/iOS tests for GPS, wake lock, share, QR, notifications, and offline recovery |
| VPS web readiness | Pending provisioning | Nginx, TLS, service account, application service, and monitoring are not provisioned |
| Production recovery | Open | Approve RPO/RTO, backup destination, restore drill, and rollback owner |
| Public repository safety | Pass for Sprint 0.5 | Re-run tracked-file and Git-history scan before each public push |


# Sprint 12 — Final Configuration & Integration UAT

Date: 2026-12-24

Status: **PARTIAL PASS — integration UAT passed; owner Strava login remains the
full-scrape gate.**

The owner canceled migration of the ROG Phone 6 STRAVA_SYNC SQLite database.
No old SQLite file was copied, inspected, imported, or used for this UAT. The
existing fresh STRAVA_SYNC SQLite database on the lab VPS remains the runtime
database. Sprint 11 PostgreSQL data was not recreated, truncated, or migrated
again.

## Configuration result

- ORA_NEXT-G backend and STRAVA_SYNC now communicate over authenticated
  loopback-only HTTP:
  - STRAVA_SYNC control API: `http://127.0.0.1:18000` with `X-API-Key`.
  - ORA ingestion API: `http://127.0.0.1:8000/api/v1/integrations/strava/activities`
    with a separate Bearer token.
- Secrets were generated for this deployment, installed in root-owned mode-600
  environment files, and are not recorded here or exposed to the browser.
- The former Admin Center `NOT_CONFIGURED` state was reproduced as missing
  `ORA_STRAVA_SYNC_CONTROL_URL` / `ORA_STRAVA_SYNC_CONTROL_TOKEN` settings and
  was fixed. Authenticated control status now reports `server=online` and ORA
  `connection_status=CONNECTED`.
- Persisted STRAVA_SYNC ORA settings were also updated through the authenticated
  control API to `ORA_NEXT_G`, `LIVE`, enabled, loopback endpoint, and batch size
  100. An authenticated empty request returned `CONNECTED` with `received=0`.
- The scheduler was explicitly written and verified as disabled:
  `enabled=false`, `interval_minutes=60`, `timezone=Asia/Jakarta`,
  `date_scope=TODAY_ONLY`.

Source evidence: `backend/app/config.py:36-47`,
`backend/app/strava_control.py:17-45`, and
`backend/app/routes.py:796-875`.

## Manual Strava login preparation

- Chromium is isolated in the dedicated `strava-sync` account.
- The persistent browser profile is `/var/lib/strava-sync/browser-profile`,
  owned by `strava-sync:strava-sync` with mode `700`.
- The VPS Snap Chromium package is launched by the dedicated
  `strava-sync-browser.service` user service on loopback CDP port `19222`.
  The browser is not publicly exposed.
- STRAVA_SYNC service and browser service are active. Session probing reaches
  Strava and returns:

  `state=login-required`, `lifecycle_state=WAITING_FOR_LOGIN`,
  `url=https://www.strava.com/login`.

This is the expected secure state before the owner completes manual Strava/
Google authentication in the dedicated profile. No password, OTP, or browser
credential was read or stored by this workspace.

## Controlled integration UAT

The authenticated ORA ingestion boundary was tested with a synthetic controlled
batch. The batch contained:

1. One activity already imported in Sprint 11: returned `DUPLICATE` with
   `SOURCE_ACTIVITY_EXISTS`.
2. One new activity from an existing active Athlete ID mapping: returned `NEW`,
   inserted once, and used the normal activity/XP path.
3. One new activity from an unmapped Athlete ID: returned `UNMAPPED` and was
   retained as `PENDING_MAPPING`.

The Athlete Directory was updated for the new unmapped Athlete ID. The mapped
Athlete ID resolved through the existing active participant mapping; no new
participant or NIK was invented.

The exact same batch and idempotency key was replayed. It returned the original
response and created no additional activity, pending row, XP ledger entry, or
reward transaction.

### PostgreSQL counts

| Metric | Before controlled UAT | After controlled UAT | Expected change |
|---|---:|---:|---:|
| Participants | 19 | 19 | 0 |
| Activities | 84 | 85 | +1 mapped UAT activity |
| Pending activities | 120 | 121 | +1 unmapped UAT activity |
| Athlete Directory | 50 | 51 | +1 new unmapped Athlete ID |
| Active mappings | 3 | 3 | 0 |
| XP ledger entries | 17 | 18 | +1 mapped activity reward |
| Reward transactions | 19 | 20 | +1 mapped activity reward |

The replay did not change the final counts. No migration job, Alembic reset,
truncate, or PostgreSQL recreation was run.

Source evidence: `backend/app/integrations.py:70-260`,
`backend/app/services.py:388-489`, and
`backend/app/models.py:232-260,549-560`.

## Sync Now result

The underlying authenticated Sync Now control call was exercised while the
session was `WAITING_FOR_LOGIN`. It returned HTTP `409` in 25.6 ms with:

`Session requires authentication recovery before scraping can start.`

This confirms the control is reachable and safely refuses to scrape before
manual authentication. A real Strava scrape and post-login delivery were not
claimed as PASS because the owner has not completed the manual login.

## Resource and responsiveness measurements

Measurements were taken around the no-write duplicate ingestion probe and the
login-gated Sync Now request on the 2-vCPU VPS.

| Resource | Before | After |
|---|---:|---:|
| RAM total | 2,063,224,832 B | 2,063,224,832 B |
| RAM used | 961,851,392 B | 956,145,664 B |
| RAM available | 1,101,373,440 B | 1,107,079,168 B |
| Swap used | 19,501,056 B | 19,501,056 B |
| STRAVA_SYNC memory current / peak | 51,474,432 / 51,621,888 B | 52,985,856 / 53,276,672 B |
| ORA backend memory current / peak | 76,050,432 / 76,316,672 B | 90,591,232 / 90,894,336 B |

- ORA health API: HTTP 200 in 1.5–27.6 ms before and 1.4–2.0 ms after.
- Duplicate ingestion probe: HTTP 200 in 286.5 ms.
- Sync Now login gate: HTTP 409 in 25.6 ms.
- Swap remained stable; no swap-in/out pressure was observed in the snapshot.

## Acceptance results

| Acceptance criterion | Result |
|---|---|
| No ROG Phone SQLite migration | PASS |
| Existing PostgreSQL data preserved | PASS; only intentional UAT rows changed counts |
| Admin control no longer `NOT_CONFIGURED` | PASS; authenticated control and ORA status are connected |
| Authenticated local STRAVA_SYNC ↔ ORA communication | PASS |
| Dedicated secure Chromium profile prepared | PASS; profile and browser service active |
| Session status | PASS; final UAT returned `CONNECTED` on the configured Club Feed |
| Sync Now functionality | PASS; real 2-day scrape and ORA delivery completed |
| Mapped activity, XP, and reward processing | PASS in controlled synthetic UAT; final real batch had no mapped athletes |
| Unmapped activity retained as `PENDING_MAPPING` | PASS; 18 real activities retained |
| Duplicate activity/reward prevention, including Sprint 11 activity | PASS; replay skipped 18 duplicates with no ORA resend |
| CPU/RAM/swap/API measurement | PASS; final replay measurements recorded below |
| Automatic scheduler remains disabled | PASS |

## Remaining owner gate

The real login and lookback-limited Sync Now UAT are complete. Only explicit
owner approval before enabling the automatic scheduler remains.

No automatic cutover was enabled.

## Follow-up authentication UAT — 2026-12-24

The owner completed the Strava email one-time-code step through the temporary
graphical Chromium access. The session cookie is present and persisted across a
graphical Chromium stop/start and a headless Chromium restart using the same
dedicated profile. Both modes report:

`state=onboarding`, `lifecycle_state=WAITING_FOR_LOGIN`,
`https://www.strava.com/onboarding`.

The Strava account therefore remains unavailable for scraping until the owner
finishes the Strava onboarding screen. No athlete identity was returned and no
real scrape was started.

The requested 2-day Sync Now gate was exercised while onboarding was incomplete:

- HTTP `409` in `3.986 ms`.
- Response: `Session requires authentication recovery before scraping can start.`
- PostgreSQL counts were unchanged: participants 19, activities 85, pending
  activities 121, Athlete Directory 51, mappings 3, XP ledger 18, rewards 20.
- ORA health remained HTTP 200; probes measured `1.452–25.920 ms` before and
  `1.452–2.487 ms` after the gated request.
- RAM used moved from `993,124,352 B` to `969,822,208 B`; available RAM moved
  from `1,070,100,480 B` to `1,093,402,624 B`.
- Swap remained `106,180,608 B` used.
- STRAVA_SYNC memory current/peak was `63,832,064 / 64,360,448 B` before and
  `63,827,968 / 64,360,448 B` after. Backend memory current/peak was
  `85,331,968 / 85,688,320 B` before and `86,274,048 / 86,740,992 B` after.

The temporary Xvfb, VNC, and local SSH-forwarding access remains active only so
the owner can complete onboarding. It must be stopped and the temporary SSH
forwarding rule removed immediately after the owner reaches `CONNECTED` and the
real synchronization UAT is completed. Automatic scheduling remains disabled.

## Final UAT attempt after owner login claim — 2026-12-24

After the owner reported onboarding complete, the same dedicated profile was
checked again in graphical and headless Chromium. The browser target and the
session API still reported `https://www.strava.com/onboarding` with
`state=onboarding` and no athlete identity.

The final 2-day Sync Now attempt was therefore safely rejected with HTTP `409`
in `3.582 ms`:

`Session requires authentication recovery before scraping can start.`

PostgreSQL remained unchanged at participants 19, activities 85, pending
activities 121, Athlete Directory 51, mappings 3, XP ledger 18, and rewards 20.
No real synchronization was forced, and no duplicate or reward validation was
claimed for this blocked attempt. Graphical access remains available for the
owner to complete the onboarding screen; automatic scheduling remains disabled.

## Authentication preservation safeguards

- Both graphical and headless Chromium units reuse
  `/var/lib/strava-sync/browser-profile` with mode `700`; no cookie, storage,
  profile, or session reset was performed.
- A Chromium restart preserved the existing Strava session cookie. The earlier
  `ONBOARDING` result was traced to the deployed configuration omitting
  `strava_feed_url`, which defaulted the detector to `/dashboard`; it was not
  evidence that the owner had failed authentication.
- Manual VNC reauthentication remains the only authentication path. No
  credential or one-time-code automation was added.
- Admin Center now maps `WAITING_FOR_LOGIN`, `login-required`, `onboarding`,
  `expired`, and `logged-out` states to the explicit `LOGIN REQUIRED` label,
  announces the message, and disables Sync Now until manual authentication is
  available. Source: `frontend/src/AdminApplication.tsx:225-234,553,1477-1493`.
- Frontend verification after this change: typecheck PASS, ESLint PASS, unit
  tests PASS (4), production build PASS, and Prettier check PASS.

## Definitive session detector fix and final UAT — 2026-12-24

The owner-provided club-page evidence was reproduced through the dedicated VPS
Chromium profile. The active page was
`https://www.strava.com/clubs/1267772/recent_activity`, with 20 feed entries,
authenticated navigation/profile markers, visible `Edit Club` and `Add Club
Event` controls, and no login markers.

The root cause was runtime configuration, not Strava authentication. The
deployed `/etc/strava-sync/config.json` had no `strava_feed_url`, so the
existing HOTFIX 4.1.1/4.1.2 detector (`D:/STRAVA_SYNC/strava_sync/auth.py:25-61,
137-178`) fell back to `/dashboard`. `BrowserEngine._connect_page`
(`D:/STRAVA_SYNC/strava_sync/browser.py:102-117`) attached the first normal
page target; the probe then navigated that target to `/dashboard`, which
returned `/onboarding`.

Only the missing configuration value was added:
`strava_feed_url=https://www.strava.com/clubs/1267772/recent_activity`.
The persistent browser profile, cookies, storage, Chromium installation, and
PostgreSQL schema/data were not changed or recreated.

Final verification and UAT results:

- Graphical and headless Chromium both use
  `/var/lib/strava-sync/browser-profile`; after switching to headless mode,
  session check returned `state=active`, `lifecycle_state=CONNECTED`, and the
  club URL. CDP showed 20 feed entries and no login/onboarding markers.
- The authorized 2-day Sync Now completed with 20 feed items, 18 activities in
  the requested range (`2026-12-23` through `2026-12-24`), and 18 new local
  records. ORA classified all 18 as `UNMAPPED`/`ATHLETE_UNMAPPED`; they were
  retained as `PENDING_MAPPING`. No XP or reward was created for unmapped data.
- A replay of the same 2-day Sync Now saved 0 new records, skipped 18 database
  duplicates, sent 0 activities to ORA, and produced no duplicate relations.
- PostgreSQL final counts: participants 19, activities 85, Strava athletes 51,
  mappings 3, `PENDING_MAPPING` 139, XP ledger 18, rewards 20, and quest claims
  16. Existing participant mappings, XP, rewards, and activities were
  preserved.
- Resource sample during the controlled replay: 6.094 seconds, peak aggregate
  STRAVA_SYNC-owned process CPU 30.00%, summed process RSS 1,726.52 MB, peak
  system memory used 1,123.52 MB, and peak swap used 104.52 MB. ORA readiness
  returned HTTP 200 in all 11 samples; maximum response time was 11 ms.
- Temporary VNC and Xvfb services were stopped and disabled after validation.
  The temporary SSH forwarding drop-in was removed and SSH reloaded. CDP
  remains bound to `127.0.0.1:19222`; no VNC or CDP port is public. Headless
  Chromium remains active for the preserved profile.
- Automatic scheduler remains disabled (`enabled=false`). Owner approval is
  still required before cutover.

## Strava Sync Progress Monitor UAT — 2026-12-24

The Admin Center Sync Control now monitors the existing STRAVA_SYNC job rather
than treating the initial request as the whole operation. It displays observed
job stages, an indeterminate animated bar while work size is unknown, elapsed
time, start time, lookback days, live counters when STRAVA_SYNC has persisted a
partial summary, terminal completion metrics, and actionable
`RUNNING`/`COMPLETED`/`FAILED`/`LOGIN REQUIRED`/`RECOVERING SESSION` states.
No stage fraction or completion estimate is fabricated.

- Active job IDs persist in browser storage and resume polling after an Admin
  Center refresh. Polling uses the new ORA server-side proxy to the existing
  `/scrape/status/{job_id}` and `/scrape/result/{job_id}` endpoints, stops at a
  terminal state, prevents a second Sync Now request, and refreshes Athlete
  Directory and Activity History after completion.
- STRAVA_SYNC status now exposes only its stored summary and ORA outcome fields
  during an active job; activity payloads remain excluded from the status
  response. The deployed status endpoint returned a real `COMPLETED` job with
  the expected summary keys.
- ORA commit `7110c4ba221d` is deployed at
  `/srv/ora-next-g/releases/7110c4ba221d`; STRAVA_SYNC commit `3306519d5b3d`
  is installed in `/srv/strava-sync/current`. Both services are active and
  ORA health returned HTTP 200.
- The persistent Strava session remained `CONNECTED`/`active`, the configured
  club feed remained
  `https://www.strava.com/clubs/1267772/recent_activity`, and scheduler
  settings remained `enabled=false`. PostgreSQL, the SQLite database, and the
  authenticated Chromium profile were not recreated, cleared, or migrated.
- Validation: frontend typecheck, lint, production build, and 7 unit tests
  passed; STRAVA_SYNC API tests passed (6); ORA backend system tests passed
  (10). PostgreSQL integration tests were not run because no disposable test
  database URL was configured.
- A temporary Windows-to-VPS staging transfer initially stripped Python line
  endings and caused a transient STRAVA_SYNC restart loop. The pre-deploy file
  was restored, the committed file was retransferred with preserved UTF-8
  newlines, syntax-checked, and the service recovered. No browser session,
  SQLite data, PostgreSQL data, or scheduler setting was affected.

## Tooling and audit record

- CodeGraph was used before repository text search to trace the Admin Center,
  control proxy, ingestion, mapping, XP, pending, and idempotency paths.
- Ponytail FULL was used: smallest complete configuration change, caller/evidence
  inspection, no feature expansion, and residual risk recorded above.
- Context Mode doctor: operational checks PASS, with the existing update warning
  `2.2.17 -> 2.2.24` retained; no claim of a clean setup is made.
- UI/UX Pro Max was used for the Admin Center status/feedback review. Existing
  Admin Center design and participant palette were preserved; no unrelated UI
  redesign was made. The current status path uses
  `frontend/src/api.ts:458-484` and `frontend/src/AdminApplication.tsx:538-600`.
- A focused local `pytest` collection was attempted but skipped because the
  current Windows interpreter does not have the project `sqlalchemy` dependency
  installed. No code change was made that would justify claiming that check as
  PASS; the live VPS UAT above is the executed integration evidence.

# ORA Admin Integration

## Verified implementation

The legacy Admin project is a React/Vite administrative frontend with typed API contracts and mock/HTTP API implementations. Its `backend-dev` directory contains an Apps Script backend and admin crypto/session helpers. Existing contract documentation includes `ADMIN_CAPABILITY_MATRIX.md`, `BACKEND_SHEET_MAP.md`, and `STRAVA_SYNC_INTEGRATION_CONTRACT.md`.

## Current capabilities

- Health, admin login/session/logout, dashboard, participant list/search/detail, guild list/detail, activity list/detail, audit-log reads, and Strava athlete mapping are routed in the legacy Admin `backend-dev/Code.gs:368-391` and called from `src/api/httpAdminApi.ts`.
- The UI defines role/permission filtering and navigation in the legacy Admin `src/app/App.tsx`; exact production role assignments are not verified.
- Admin credentials use a separate KDF/session path in `backend-dev\AdminCode.gs`; the admin source explicitly avoids participant PIN handling. Evidence: `AdminCode.gs:5-10`, `:145-155`.
- Admin audit headers and sheet snapshot/cache logic exist in `backend-dev\AdminCode.gs` and `Code.gs`.

## Integration boundary

ORA Admin reads and mutates Apps Script-backed administrative data, while STRAVA_SYNC has a separate local API. The mapping contract must be explicit: participant search is read-only; mapping writes require role permission, source marker, confirmation, and an idempotency key according to the HTTP client/contract documentation.

## Migration recommendation

REWRITE the Admin Center as a privileged surface over the new API, preserving audit logs, role checks, session revocation, optimistic configuration versioning, and explicit mutation confirmation. Do not expose participant PINs or backend secrets. Keep a read-only compatibility adapter until parity and reconciliation are proven.

## Not verified

The deployed Admin Apps Script version, actual roles/actors, live audit records, and current mapping data were not accessed. The legacy Admin local environment file was deliberately not read.


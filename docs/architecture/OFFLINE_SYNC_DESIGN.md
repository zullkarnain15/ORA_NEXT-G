# Offline PWA Data and Sync Design

## Client boundary

The browser may persist an activity draft, GPS/session metadata, import payload, and a sync queue. PostgreSQL remains the authority after server acknowledgment. IndexedDB is the proposed browser store; exact schema and quota behavior require device testing.

## Queue record

Proposed fields: client request ID, participant/session reference, activity source ID, immutable payload hash, payload status, attempt count, next attempt time, last error code, created/updated timestamps, and upload completion marker. Never store plaintext credentials.

## State machine

`LOCAL_DRAFT -> READY -> SENDING -> ACKNOWLEDGED` or `FAILED_RETRYABLE`, `FAILED_TERMINAL`, `NOT_ELIGIBLE`, `QUARANTINED`.

Only `ACKNOWLEDGED` may remove the retry obligation. `DUPLICATE` is a successful terminal acknowledgment for the same source activity; it must not award XP again.

## Session and conflicts

- Expired sessions pause protected uploads and require re-authentication; queued payloads remain local until the user resumes or deletes them.
- Interrupted uploads retry with the same request ID and source activity ID.
- Server wins for canonical activity status and reward outcome; local unsent edits remain a separate draft/conflict until explicitly resolved.
- Storage eviction is possible on mobile browsers; the UI must warn before recording and offer export/manual import fallback where practical.
- Background GPS and background synchronization are not assumed equivalent across browsers/devices; foreground/manual recovery remains required.


# PWA Capability Gates

| Capability | Status | Gate |
|---|---|---|
| Installability/manifest | Source-supported | HTTPS, manifest, service-worker, and browser install tests |
| Foreground GPS | Source-supported in legacy web adapter | Secure context, permission, accuracy, pause/resume tests |
| Background GPS | Browser-dependent; native path has no guaranteed equivalent | Physical Android/iOS lock-screen, battery, and interruption tests |
| Screen lock/wake lock | Browser/device-dependent | Physical-device behavior and fallback messaging |
| IndexedDB offline persistence | Proposed/compatible | Quota, eviction, restart, and recovery tests |
| Server synchronization | Proposed/compatible | Idempotency, retry, session expiry, interrupted upload tests |
| Android share target | Existing manifest/source support | Installed Android Chrome PWA with Strava text/image tests |
| iOS sharing/Shortcuts | Existing hooks; not equivalent to Android share target | Physical iOS share-sheet and Shortcut tests |
| QR camera | Existing Flutter path; browser camera is possible | Permission, low-light, duplicate scan, fallback tests |
| Notifications | Not confirmed in legacy source | Product decision plus permission/push provider/device tests |
| Cache updates | Proposed service-worker versioning | Stale-client, rollback, and update prompt tests |

No scope reduction is approved. GPS/activity requirements remain retained until physical-device evidence or owner approval changes them.

## Brand and interaction gate

The PWA must preserve the owner-approved SNES 16-bit pixel-art / retro RPG identity while retaining modern usability. Pixel assets must remain crisp, sprite motion must respect reduced-motion preferences, and all touch, keyboard, contrast, focus, and responsive requirements remain mandatory. UI/UX Pro Max screenshot review is required before frontend acceptance.

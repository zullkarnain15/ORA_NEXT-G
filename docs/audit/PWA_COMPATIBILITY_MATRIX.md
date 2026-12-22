# PWA Compatibility Matrix

This matrix separates source-confirmed behavior from browser assumptions. No physical-device testing was performed in Sprint 0.2.

| Capability | Source evidence | Confirmed from source | Browser/PWA assessment | Required validation |
|---|---|---|---|---|
| Foreground GPS | `browser_tracking_capabilities.dart:10-57` uses Geolocation `watchPosition`; native adapter exists | API integration exists | Generally available in secure, permissioned foreground pages | Chrome Android, Safari iOS, denied/revoked permission |
| Background GPS | Android `TrackingService.kt` and native tracking adapter | Native path exists | Browser PWA background execution is not equivalent and may be suspended | Physical Android/iOS soak tests, lock screen, battery saver |
| Screen lock | `BrowserWakeLock` in `browser_tracking_capabilities.dart:98+` | Wake-lock adapter exists | Support varies by browser, visibility, permission, and device | Lock/unlock and battery tests |
| Offline storage | Flutter SQLite tables and sync queue in `activity_store.dart:71-172` | Native/local model exists | IndexedDB/Cache API can provide storage, but schema and quota differ | Offline create, restart, quota, recovery, conflict tests |
| Background synchronization | Service worker currently handles share payloads; no proof of reliable periodic sync | Share service worker exists | Background Sync/periodic sync support is inconsistent and not a replacement for server jobs | Browser matrix; design explicit retry UX |
| Android share target | `web/manifest.json` declares multipart `share_target`; service worker receives POST | Confirmed in source | Supported on compatible installed Chromium PWAs; install/device behavior required | Android Chrome installed PWA with Strava share |
| iOS activity sharing | `iphoneShortcut`/share setup files exist; manifest share target alone is insufficient | Source hooks exist | iOS share sheet/Shortcuts behavior is platform-specific | Physical iOS test with Strava and image/text payloads |
| Camera/QR scanning | `attendance_scanner_screen.dart`, camera cleanup, scan gate | Flutter implementation exists | Browser camera/getUserMedia is possible only in secure context with permission | Android/iOS browsers, low light, denied permission, duplicate scan |
| Notifications | No confirmed browser notification implementation found in the audited source set | NOT VERIFIED | Web Notifications/Push need permission, service worker, and a push provider | Search/confirm current source and device test |
| Installability | `manifest.json`, icons, standalone display, service worker | Manifest and assets exist | Installability depends on HTTPS, manifest validity, service worker, and browser | Lighthouse/installed PWA tests |
| Device permissions | Location, camera, wake lock paths expose permission failures | Permission error mapping exists for location | Permission UX and persistence differ by OS/browser | Deny/regrant/OS settings tests |

## Migration boundary

Foreground tracking, import, QR scanning, installability, and local persistence can be designed for PWA. Reliable background GPS, background sync, screen-lock guarantees, and iOS sharing must remain explicit product/technical decisions and cannot be assumed from the existing Flutter implementation.


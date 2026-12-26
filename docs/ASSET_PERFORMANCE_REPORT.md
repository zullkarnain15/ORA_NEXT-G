# Orathia Asset and PWA Performance Report

Date: 2026-12-26
Branch: `feature/orathia-visual`
Baseline: `d8f9532`
Scope: frontend assets, route loading, Phaser loading and service-worker behavior only. No backend, database, business logic or VPS deployment changes.

## Executive result

The production frontend now ships the scenic artwork as WebP, splits the participant and Admin Center applications at the route boundary, and keeps Phaser as one dynamic shared chunk. The built `dist` directory decreased from 10,673,968 bytes to 2,516,184 bytes. The measured visual asset set in the production output is 859,188 bytes (839.1 KiB), below the 3 MB budget.

The defined throttled Home profile still misses the aspirational LCP target: cold LCP was 5,888 ms and warm LCP was 3,180 ms. These are actual preview measurements with service workers blocked, 150 ms latency and 1.5 Mbps downlink; they are not presented as device or VPS results. Home static transfer was 667,913 bytes in both runs because Vite preview did not provide production HTTP compression/cache behavior. The independent compression estimates below are file-level zlib estimates, not observed HTTP response headers.

## Baseline versus optimized build

| Metric | Baseline (`d8f9532`) | Optimized local build | Change |
|---|---:|---:|---:|
| `dist` raw bytes | 10,673,968 | 2,516,184 | -76.4% |
| Sum of per-file gzip-9 estimates | 9,368,854 | 1,302,303 | -86.1% |
| Sum of per-file Brotli-11 estimates | 9,187,773 | 1,222,340 | -86.7% |
| Shipped visual assets | not budgeted | 859,188 bytes | 839.1 KiB |
| Initial index JavaScript | 389,242 bytes | 263,887 bytes | route code split |
| Phaser chunk | 1,193,374 bytes | 1,193,385 bytes | one shared chunk retained |
| CSS in main/prototype/application chunks | 70,149 bytes | 70,161 bytes | split with routes |

Largest optimized output files are Phaser 1,193,374 bytes, Home route JavaScript 263,887 bytes, Home panorama 136,314 bytes, Guild Hall 88,100 bytes, profile stage 88,024 bytes, Admin Center route 82,130 bytes, Run import 69,618 bytes and Run finish 55,598 bytes. The Phaser warning remains visible in the build because the engine is still a large dependency; the warning was not hidden by changing `chunkSizeWarningLimit`.

## Asset changes

The following referenced scenic assets were encoded to WebP with dimensions and aspect ratios preserved:

- Home panorama: 136,314 bytes.
- Profile and Guild panoramas: 88,024 and 88,100 bytes.
- Run import and finish scenes: 69,618 and 55,598 bytes.
- Quest header: 27,492 bytes; seven quest panoramas: 34,836–46,824 bytes.
- Five Home card backgrounds: 9,594–13,162 bytes.

The original PNG masters remain in the design/source locations and are not imported by production code. The manually smoothed Trail Runner sheet remains PNG (34,432 bytes) and was not regenerated or converted. Legacy navigation icons remain in the existing local/private asset workflow and were not altered. `run-header.png` and decorative PNG files that are not referenced remain source/design references and are not emitted by the build.

Original PNG and WebP were visually compared for Home, profile and card-level artwork at rendered size; no visible degradation was observed in the reviewed samples. WebP conversion was performed locally with a browser encoder because the repository environment did not provide ImageMagick, cwebp, ffmpeg or Pillow. Design masters were not overwritten.

## Loading and network measurements

Profile: local `vite preview`, Chromium, 390x844 viewport, service workers blocked for repeatable cold/warm comparison, 150 ms latency, 187,500 bytes/sec downlink (1.5 Mbps), mocked API responses. Measurements include actual browser timing and static response transfer; they are not estimates.

| Route | Elapsed | LCP | Static transfer | Static encoded |
|---|---:|---:|---:|---:|
| Home cold | 9,105 ms | 5,888 ms | 667,913 B | 660,713 B |
| Home warm | 6,055 ms | 3,180 ms | 667,913 B | 660,713 B |
| Quest | 2,973 ms | 1,864 ms | 194,554 B | 189,754 B |
| Run | 3,976 ms | 2,272 ms | 246,492 B | 241,392 B |
| Guild | 3,026 ms | 2,020 ms | 208,038 B | 203,538 B |
| You | 6,338 ms | 2,516 ms | 561,597 B | 555,897 B |
| Admin Center | 2,525 ms | 1,364 ms | 122,277 B | 120,177 B |

Home loads its critical panorama eagerly. Quest, Run, Guild and You load their route chunks and page-specific artwork only after navigation. You includes the one Phaser chunk and Trail Runner asset, so it is intentionally heavier than the other participant routes.

## Phaser

`PhaserRunner` remains the only dynamic `import('phaser')` site and the build emits one Phaser runtime chunk. Idle, walk and run animation definitions, nearest-neighbor rendering, reduced-motion fallback, visibility pause and destroy-on-unmount behavior remain intact. No second Phaser runtime or engine replacement was introduced.

## PWA and cache behavior

The existing versioned `ora-shell-*` cache and update prompt remain in place. Navigation remains network-first with the cached index as offline shell fallback. The service worker now caches successful requested static assets matching the hashed JS/CSS/image/font/JSON extensions, while continuing to exclude `/api/`, `/local-ora-assets/`, non-GET and cross-origin requests. No authenticated API response, credential or private local asset is cached. The PWA test verifies the versioned cache contains the Home WebP after reload and contains no `/api/` entry.

## Screenshots reviewed

These are the rendered 390px portrait screenshots produced by the existing Playwright visual checks:

- [Home](../frontend/test-results/orathia-home-Orathia-Home--bd3b1-l-participant-data-at-390px-chromium/orathia-home-390.png)
- [Quest](../frontend/test-results/quest-v2-Quest-V2-fits-390px-portrait-chromium/quest-v2-390.png)
- [Run](../frontend/test-results/participant-ui-cleanup-RUN-7e5cc-e-a-compact-portrait-layout-chromium/run-visual-390.png)
- [Guild](../frontend/test-results/guild-visual-Guild-Hall-ke-d5ecb--and-scenic-portrait-layout-chromium/guild-visual-390.png)
- [You](../frontend/test-results/you-visual-YOU-keeps-profi-f8168-rames-and-legacy-navigation-chromium/you-visual-390.png)
- [Admin Center](../frontend/test-results/admin-responsive-admin-center-has-no-page-overflow-at-1366px-chromium/admin-1366.png)

## Validation

Final local results:

- `npm test`: 3 test files, 10 tests passed.
- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm run build`: passed; the expected Phaser >500 KB warning remains visible.
- `npm run test:e2e -- --project=chromium`: 44 passed, covering Admin Center, Home, Quest, Run, Guild, You, feature flags, import terminal states, attendance and prototype smoke checks.
- `npm run test:e2e:pwa`: 3 passed, including manifest/registration, offline shell, responsive layout, versioned static cache and update prompt/cache cleanup.
- Existing visual checks rendered Home at 360/390/430px, Quest at 360/390/430px, Run at compact portrait and desktop, Guild at portrait, You at portrait and Admin at desktop; the reviewed 390px screenshots are linked above.

The public build intentionally excludes the existing private `/local-ora-assets` bundle unless `ORA_INCLUDE_LOCAL_ASSETS=true`; this is an existing redistribution policy, not a performance regression. No physical device, real production VPS, live Strava integration or production HTTP compression test was available in this local validation. Offline shell behavior was tested; offline participant data behavior is not claimed.

UI/UX Pro Max guidance was applied for route-level loading and heavy-module boundaries. Ponytail FULL review was used for the smallest complete change, caller/evidence inspection, staged-diff review and skipped-check reporting.

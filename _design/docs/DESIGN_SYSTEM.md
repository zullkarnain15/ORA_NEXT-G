# ORA NEXT-G — Design System
Version 1.0 | Approved design direction, prototype asset delivery | 2026-12-26

## 1. Identity and scope
- Public name and logo: retain existing ORA / OTO Runners Adventure branding.
- Visual theme: Orathia Emerald; original 16-bit pixel art, fantasy adventure, mobile portrait.
- Urban environments are one part of Orathia, not the product identity or a running category restriction. Also accommodate road, nature, trail, parks and fantasy landscapes. Do not display labels/taglines like "Urban Fantasy Running Club", "Urban Fantasy Edition", or other invented marketing copy. Do not replace the existing logo using a reference image.
- Base character: approved Trail Runner concept B; appearance only, not a restriction on the kind of running participants do.
- Reference files illustrate styling only. Keep real participant data, existing translations, navigation and permissions.
- Admin Center retains its separate blue visual identity. This work focuses on participant UI.

## 2. Orathia Emerald tokens
| Token | HEX | Role |
|---|---|---|
| background | #142E2A | page background |
| surface | #1E4038 | main card |
| raised | #2E594A | raised panel and muted borders |
| accent | #43C6B4 | primary action, active navigation, stats |
| progress | #8DDA78 | XP and success |
| achievement | #F6C65B | level, award, pending |
| text | #FFF3DB | readable text |
| danger | #FF8379 | error, or event accent when non-semantic |

Use dark ink on filled bright buttons/badges. Do not rely on color alone for status; include existing text or icon. Contrast check text at 4.5:1 for normal text, 3:1 for large text and essential non-text boundaries; use appropriate contrast overlays for background imagery. CSS variable values are defined in the included prototype tokens file. Avoid scattered hardcoded colors. Home card borders use the `--orathia-card-border` mint token and stepped pixel corners; do not add neon outer outlines or rounded corners to the participant card family.

### Shared participant pixel frame

Use `frontend/src/styles/ora-pixel-frame.css` and the `ora-pixel-frame` class on every outer participant card that belongs to the main card hierarchy across HOME, QUEST, RUN, GUILD and YOU. This is the shared frame used by the Home Adventurer Card, Level Progress, statistic cards, Event Attendance, Quest mission cards, Run feature/submission cards, Guild cards and YOU RPG Stats. It owns the stepped corners, emerald double-line treatment, small green corner glints, surface tone and border weight. Artwork and live content belong in a nested surface layer without another frame. Do not nest `ora-pixel-frame` elements or add a second border to the same card.

Home artwork layering uses a separate absolute artwork layer at `inset: 2px` inside the shared frame. The artwork layer sits at `z-index: 0`, live headings, values and controls sit at `z-index: 1`, and the shared frame glints sit above both. The surface remains the frame base. Use a left-side readability gradient only on the artwork layer and keep the right-side scenery visible. Do not place artwork on the padded content surface, because that creates a gap before the inner frame.
For `Panel`-based cards, use `frameContent` so the shared frame has one artwork layer and one content layer; `frameArtworkClassName` is reserved for full-bleed scenic backgrounds. Inputs, buttons, tabs, progress bars, table rows, stat tiles and other controls remain unframed nested content. Empty and conditional cards use the same outer frame when they are part of the main card hierarchy.

## 3. Typography and layout
- Preserve existing licensed pixel font for short titles and display headings; regular existing sans-serif for body, actions, and numbers. Do not add a new font without checking its license.
- Portrait first, use safe areas, responsive spacing (suggested 4/8/12/16/24px), minimum 44px touch targets and no horizontal overflow.
- Card: dark forest surface, restrained stepped pixel corners, readable cream text. Card artwork uses full-bleed CSS backgrounds with a surface-colored readability fade; never render decorative sticker/cutout images above card content.
- Primary action: teal fill with dark text; secondary: teal outline, dark background and cream text; destructive: coral outline + label; disabled: muted but readable.
- XP: green progress fill with gold accent. Keep XP number outside the fill or high-contrast against either segment.
- Status: preserve actual state values and wording from existing behavior; green success, gold pending, coral error. Never imply a different backend status.
- Keep five navigation items Home, Quest, Run, Guild, You in that order, with existing routes and permissions. Teal active state, legible inactive states. Do not change feature labels based on illustrative UI kit.

## 4. Asset registry
Paths relative to frontend/src/assets/. All artwork in the pack is original concept/prototype artwork.

| Path | Function |
|---|---|
| characters/base/trail-runner.png | Latest manually polished 512×192 transparent sheet, 24 cells of 64×64; used by idle, walk and run |
| characters/base/trail-runner.json | animation metadata |
| characters/v1/novice-adventurer.png | Novice Adventurer, levels 1–9, 543×724 RGBA |
| characters/v1/adventure-runner.png | Adventure Runner, levels 10–24, 543×724 RGBA |
| characters/v1/crimson-guardian.png | Crimson Guardian, levels 25–49, 543×724 RGBA |
| characters/v1/orathian-champion.png | Orathian Champion, level 50+, 543×724 RGBA |
| characters/v1/effects/red-foot-aura.png | Red foot aura effect layer |
| characters/v1/effects/gold-body-aura.png | Gold body aura effect layer |
| characters/v1/effects/star-glow.png | Gold champion star-glow effect layer |
| characters/v2/atlases/novice-adventurer.webp | 6×3 runtime atlas, IDLE/WALK/RUN frames |
| characters/v2/atlases/adventure-runner.webp | 6×3 runtime atlas, IDLE/WALK/RUN frames |
| characters/v2/atlases/crimson-guardian.webp | 6×3 runtime atlas, IDLE/WALK/RUN frames |
| characters/v2/atlases/orathian-champion.webp | 6×3 runtime atlas, IDLE/WALK/RUN frames |
| environments/home-city-promenade.png | Home city scene; no baked text or player |
| environments/profile-stage.png | Compact YOU identity-card scenery with readability fade |
| decor/decor-activities.png | jogging track |
| decor/decor-distance.png | bridge |
| decor/decor-time.png | clock tower |
| decor/decor-level.png | planter |
| decor/decor-event.png | finish gate |
| icons/nav-home.png | cottage |
| icons/nav-quest.png | parchment |
| icons/nav-run.png | running shoe |
| icons/nav-guild.png | shield |
| icons/nav-you.png | cropped from approved base sprite, no goggles |

### User-approved legacy participant navigation override

The participant bottom navigation must use the existing legacy artwork from `/local-ora-assets/`: `home.png`, `quest.png`, `run.png`, `guild.png`, and `you.png`, in that order with labels HOME, QUEST, RUN, GUILD and YOU. The RUN icon is the running-person sprite, not the newer shoe icon. Do not replace these five images with mockup icons, emoji, Lucide icons or cropped screenshots; this override applies globally to all participant screens.

### Card background correction v1.1

The five Home card illustrations use the full-bleed background assets below. They are CSS `background-image` layers, not foreground `<img>` elements. Keep all labels, values, buttons, progress and borders as live UI above the artwork.

| Card | Background asset |
|---|---|
| Activities | `backgrounds/cards/card-bg-activities.png` |
| Distance | `backgrounds/cards/card-bg-distance.png` |
| Time | `backgrounds/cards/card-bg-time.png` |
| Level Progress | `backgrounds/cards/card-bg-level.png` |
| Event Attendance | `backgrounds/cards/card-bg-event.png` |

Use `background-position: right center`, no-repeat, and a surface-colored left-to-right fade so the artwork blends into `#1E4038` and the left text safe zone remains readable. Use `cover` for compact stat cards; use a right-aligned `auto 100%` layer for wide level and event cards. Do not add white halos, sticker outlines, stacked borders, or extra decorative layers. Crop or suppress artwork at narrow widths when required to preserve 4.5:1 normal text contrast and keep values/actions fully readable. The previous `decor-*` files remain in the registry for rollback only and must not render on the Home cards.

## 7. Quest Board — Scenic Mission Cards v1.0

The Quest Board extends Orathia Emerald with a scenic banner and reusable mission cards. Use the real structured `quest_type` value to select one of the individual panorama backgrounds below; do not infer artwork from the title or render the approved mockup as a screenshot.

| Quest type | Background asset |
|---|---|
| `DISTANCE` | `quests/quest-distance.png` |
| `RUN_COUNT` | `quests/quest-run-count.png` |
| `DURATION` | `quests/quest-duration.png` |
| `RUN_DAYS` | `quests/quest-run-days.png` |
| `STREAK` | `quests/quest-streak.png` |
| `XP` | `quests/quest-xp.png` |
| `GUILD_DISTANCE` | `quests/quest-guild.png` |

Use `quests/quest-header.png` as the Quest Board header background with a dark left text zone. Quest cards keep a scenic upper section that fades into the flat surface information area. Progress, percentage, status, reward XP, title, period and claim controls remain live React UI. Preserve All/Daily/Weekly/Monthly filters, claim eligibility, loading/error/empty states and actual units. Unknown types use the plain surface fallback. Keep four filters readable at 360px, wrap long names without clipping, use one stepped border, and avoid stickers, white halos, stacked frames and Phaser on Quest.

## 8. RUN Adventure — Scenic Import and Submission Cards v1.0

The participant RUN page uses the following environment backgrounds from the approved RUN visual pack. These are CSS background layers only; React owns all live headings, form controls, status values, actions and feature-flag behavior.

| Surface | Background asset | Treatment |
|---|---|---|
| RUN header | Plain Orathia gradient | keep the RUN ADVENTURE title calm; `run-header.png` remains a pack reference and is not rendered behind the title |
| Strava Activity Import | `environments/run-import.png` | compact 80–112px scenic strip fading into the surface |
| Latest Submission | `environments/run-finish.png` | subdued top/right finish scene fading into the surface |

Use `#142E2A` / `#1E4038` surfaces, `#43C6B4` filled primary actions, `#8DDA78` success, `#F6C65B` pending, `#FF8379` failure and `#FFF3DB` text. Keep the input on an opaque surface below the import strip; never place artwork behind readable form content. Keep a single restrained card border, no stickers, white halos, stacked frames or screenshot backgrounds. Preserve the existing Live Run, Activity Import, Attendance, OCR and Activity History feature flags, real Strava submission/status flow, duplicate protection and View Activity destination. No backend, database, queue, auth, XP, quest, reward or Admin Center changes are part of this visual update.

At 360px, 390px and 430px portrait widths, keep the title, URL field, submit action, latest status/message and View Activity action readable with no horizontal overflow. Use 44px minimum controls and retain the existing status text and terminal-state behavior.

## 9. Guild Hall — Dynamic Ranking Cards v1.0

The participant Guild Hall uses `environments/guild-hall.png` as one integrated CSS background for the My Guild hero card. The scenic clubhouse is right-weighted with a dark emerald readability fade; guild name, emblem, Members, Guild XP and Distance remain live React content. Do not render the panorama as a sticker or use the approved reference screenshot as a UI background.

Keep the existing My Guild, Global Ranking and Guild Ranking tabs, real emblem, member rows, rank values, columns, current-user highlight, loading/error/no-guild semantics and API behavior. Use solid Orathia surfaces for ranking cards, teal active tabs, gold display values and cream body text. Preserve one visible border, no white halos or stacked frames, 44px tab targets, readable long names/large values and no horizontal overflow at 360px, 390px or desktop widths. No backend, Admin Center, membership, XP, activity, reward or navigation changes.

## 10. YOU Profile — Pixel Frame and Trail Runner v1.0

The participant YOU page keeps the existing profile, nickname save, logout and Adventure Log behavior. Use the brighter `frontend/src/assets/orathia/environments/profile-stage.png` from `ORA-You-Brightness-Fix-v1.1` as one integrated Identity-card scene. Its baked text-safe fade belongs on the left, with live NIK, Division and Guild copy there and the animated Trail Runner on the right over the stone path. Do not add an inner border, opacity, brightness filter or full-width dark scrim over this scene. Use the reusable `ora-pixel-frame.css` stepped frame for the Identity, RPG Stats and Adventure Log outer cards. Nested stat tiles and activity rows use simple borders/dividers only—no stacked frames.

Mount the existing `PhaserRunner` adapter with the latest manually polished `trail-runner` spritesheet and metadata for the Identity card idle character. The same asset must serve idle, walk and run animations without regeneration or overwrite. Preserve lazy loading, idle animation, reduced-motion behavior, visibility pause, destroy-on-unmount and static fallback. Do not add equipment/customization UI or a second renderer per card. Preserve all five legacy participant navigation images defined above. Keep RPG Stats 2x2 on portrait, Adventure Log filters/statuses/rows/order and all real values unchanged. Validate 360px, 390px and desktop with no horizontal overflow and minimum 44px controls.

The profile scenic image includes its own natural brightness and left text-safe fade. CSS and Phaser must leave the image at full opacity with no brightness filter, duplicated gradient or opaque overlay across the right-hand scenery. Phaser remains transparent and the sprite remains untinted. Position the runner's feet on the visible stone path with breathing room at each supported viewport.

### Asset performance and PWA loading

Scenic environments and quest/card panoramas should use WebP when visual review confirms no unacceptable degradation. Preserve source dimensions, aspect ratio, crop and transparency requirements; keep design masters in `_design` and do not ship both source PNG and optimized WebP when only one is referenced. Targets are 80–150 KB for panoramas and 20–60 KB for card backgrounds where practical. The manually polished Trail Runner spritesheet and the five legacy navigation icons remain lossless PNG assets with exact frame dimensions, colors and transparency.

Use route-level code splitting for page and Admin Center code when safe. Do not lazy-load critical above-the-fold Home artwork. Phaser is dynamically imported only by `PhaserRunner`, must remain one shared runtime chunk, and must preserve idle/walk/run, reduced-motion fallback, visibility pause and destroy-on-unmount behavior. Do not hide a large-chunk warning by only raising a warning limit.

Performance budgets are: initial Home frontend transfer <=1 MB compressed where feasible, LCP <=2.5 s on the defined test profile where feasible, and production visual assets <=3 MB. Every exception must be measured and reported rather than inferred. The versioned service-worker cache may cache hashed static assets requested by the app, while HTML stays network-first with the cached shell as fallback. API, credential, private/local asset and cross-origin requests remain excluded.

Reference sources: reference/home-approved.png, ui-kit-approved.png, decor-master.png, icon-master.png, character-source/. The UI mockup is never to be displayed as a flat screenshot. Preserve its composition and use live data. The UI kit includes incidental mock branding/tab labels; those are not adopted.

## 5. Phaser and future extensions
- Integrate Phaser as optional visual layer on Home within the React + TypeScript PWA, not a rewrite. React owns navigation, labels, cards, data, and functional controls.
- Background right-hand composition includes a path for the character, left is text safe zone. Responsive crop may need an additional dark overlay.
- Sheet: 64×64, row-major, 8 columns, 3 rows; idle 0–7 at 6 FPS, walk 8–15 at 8 FPS, run 16–23 at 11 FPS, loop. Preserve pixel crispness (nearest filtering). Provisional origin: (0.5, 0.95).
- One base character, no new inventory/weapon/customization systems. Establish frame-level attachment points for head, hands and back when adding modular equipment. Current sprite includes base clothes; a naked/layered equipment-ready sprite has not been created. Keep asset IDs stable and prepare separate folders later for costumes, weapons, accessories, companions, effects. No need to implement future functionality now.
- Pause animation when hidden; respect reduced motion. Destroy scene/game on unmount. Static fallback if renderer fails. Load Phaser only where required.
- Existing companion/mascot may remain if already supported; do not create new companion/equipment from the mockup.

## 6. Prototype QA and rollout
- Working crops include alpha threshold normalization; decorative art has some light edge halos requiring local visual QA/cleanup. Original source sheets retained. Test icons at actual 24–32px screen size and decor at small card size; adjust visual weight and cropping without changing approved designs.
- Source art is not a production tileset. Do not claim map functionality; no world map in this phase.
- Local development in branch feature/orathia-visual from up-to-date main. Do not merge main or deploy VPS without explicit approval. Commit/push branch permitted.
- Review repo structure and existing styles before copying; merge additively, never blindly overwrite existing files or AGENTS.md.
- Preserve API, databases, participant auth, XP, attendance, activity imports, Strava Integration, feature flags and all existing behavior. Do not change backend for this cosmetic phase.
- Local acceptance: Home visually matches approved composition, all values real/dynamic, full navigation works, no new horizontal scroll at 360px or 390px portrait, icons and status text readable, animations and reduced-motion fallback work, no console errors; confirm existing smoke checks and build. Show screenshots before requesting merge.
- This file is the single source of truth. Update it and the registry whenever approved design standards change; do not invent a new palette/style per feature.

## 11. Character System V1 — cosmetic evolution and Wardrobe

Character System V1 is an additive participant cosmetic system. It supersedes the earlier profile note that prohibited customization UI, but does not change the approved page compositions, five legacy navigation icons, XP, level, quest, reward, attendance or activity behavior. Use React for data, controls and accessibility; use the lightweight transparent `CharacterRenderer` CSS layer, not Phaser, for the Wardrobe and current character preview.

The active Evolution Master is the source of truth for stable IDs, names, inclusive level ranges, theme colors, sprite paths, effects and enabled state. Initial ranges are novice-adventurer 1–9, adventure-runner 10–24, crimson-guardian 25–49 with `red-foot-aura`, and orathian-champion 50+ with `gold-body-aura,star-glow`. Persistent ownership is idempotent. AUTO selects the active evolution for the participant level; CUSTOM requires persistent ownership and an available character. Disabled or unavailable selections fall back safely without deleting ownership.

The supplied `_design/ora-character-v1` pack is copied to `frontend/src/assets/orathia/characters/v1/` without regenerating or overwriting source artwork. The four 543×724 transparent sprites use a shared feet baseline. Effects remain separate absolute layers above/below the sprite as appropriate, use pixel-crisp rendering, pause under `prefers-reduced-motion`, and never apply a full-card brightness or darkening filter. Wardrobe supports a full-body preview, Auto Evolution/Custom Costume mode, unlocked/locked collection, and 44px minimum controls.

## 12. Character Animation V2

CharacterRenderer uses the supplied `_design/ora-animation-v2` atlases for frame animation. Each atlas is a 6×3 grid of 256×342 cells with four IDLE frames, six WALK frames and six RUN frames. Runtime imports use transparent WebP atlases under `frontend/src/assets/orathia/characters/v2/atlases/`; the PNG frames and atlases remain source assets under `_design`.

IDLE, WALK and RUN use 4, 8 and 11 frames per second. Home runs a 3-second IDLE, 3-second WALK and 4-second RUN loop with bounded path movement and direction changes. Wardrobe exposes the three preview states. YOU uses IDLE. The renderer mirrors the complete visual layer for LEFT facing, so character effects remain attached during movement and direction changes.

Animation frames update through one requestAnimationFrame controller per visible renderer without React state updates per frame. IntersectionObserver, document visibility and `prefers-reduced-motion` stop motion and return the selected or idle pose. Characters without a V2 atlas use the V1 static sprite fallback. Preserve the latest user-redesigned `gold-body-aura.png`, `red-foot-aura.png` and `star-glow.png` assets without regeneration.

Admin Character Management uses a data-backed draft → Preview → Apply workflow. Apply validates that ranges start at level 1, have no overlaps or gaps, and end with one unlimited range; activation is atomic, refreshes assignments without rewriting participant progression, reports affected participants and writes character audit history. Drafts have no participant effect. Asset metadata and source paths remain versioned with the migration and registry.

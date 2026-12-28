# ORA_NEXT-G Design System Master

Status: owner-approved permanent brand identity
Approved: 2026-12-22; legacy palette reaffirmed by owner in Sprint 10 on 2026-12-23

This file is the source of truth for all future ORA_NEXT-G frontend work. Page-specific design files may refine layout or interaction, but may not replace this identity without explicit owner approval.

The approved Visual Sprint 01 Orathia Emerald extension below is integrated from `_design/docs/DESIGN_SYSTEM.md`. It applies to participant visual work while preserving the original ORA identity, existing functionality, and the separate Admin Center palette.

## Brand DNA

- Art style: SNES 16-bit pixel art.
- Theme: retro RPG adventure.
- Gamification: classic RPG language, progression, quests, rewards, guilds, and badges.
- Branding: original ORA identity; preserve existing ORA logo, icons, guild emblems, mascots, badges, layouts, and visual characteristics.
- Animation: lightweight pixel-sprite animation; keep motion purposeful and respect reduced-motion preferences.
- Platform: modern mobile-first PWA with responsive, accessible interaction.

Do not use proprietary Nintendo characters, sprites, artwork, or copied game assets. Do not introduce generic corporate SaaS styling or an unrelated visual theme.

## Color tokens

Use these tokens centrally in CSS/theme configuration. Components must consume semantic tokens rather than raw hex values.

| Token | Hex | Intended role |
|---|---|---|
| `--ora-forest` | `#0E2118` | Primary ORA green |
| `--ora-forest-deep` | `#09150F` | Scaffold/background |
| `--ora-forest-light` | `#163828` | Raised navigation state |
| `--ora-panel` | `#13281D` | Cards and surfaces |
| `--ora-panel-alt` | `#1A3325` | Inputs and selected surfaces |
| `--ora-cream` | `#F4E7C5` | Primary readable text |
| `--ora-cream-muted` | `#CDBF9A` | Secondary text |
| `--ora-gold` | `#E0A83A` | XP, rewards, and primary highlight |
| `--ora-orange` | `#D86F32` | Error/warning/secondary emphasis |
| `--ora-moss` | `#6F8F4E` | Nature accent |
| `--ora-outline` | `#6B5B32` | Borders and dividers |
| `--ora-success` | `#8CC36B` | Success state |
| `--ora-teal` | `#49B8A6` | Claimed/completed state |
| `--ora-rank-blue` | `#4D9DE0` | Ranking/admin accent |

Recommended semantic aliases:

```css
:root {
  --ora-forest: #0E2118;
  --ora-forest-deep: #09150F;
  --ora-forest-light: #163828;
  --ora-panel: #13281D;
  --ora-panel-alt: #1A3325;
  --ora-cream: #F4E7C5;
  --ora-cream-muted: #CDBF9A;
  --ora-gold: #E0A83A;
  --ora-orange: #D86F32;
  --ora-outline: #6B5B32;
  --color-primary: var(--ora-forest);
  --color-success: var(--ora-success);
  --color-reward: var(--ora-gold);
  --color-secondary: var(--ora-orange);
  --color-surface: var(--ora-panel);
  --color-ink: var(--ora-forest-deep);
}
```

Owner-approved Sprint 3A baseline: use legacy Flutter forest `#0E2118` and forestLight `#163828` (`lib/core/theme/ora_theme.dart`, `OraColors.forest` / `forestLight`) for dominant ORA interactive styling. Reserve Classic Red for danger and errors.

### Admin Center operational palette

The Admin Center has a page-scoped dark navy palette for operational readability. These tokens do not change the participant application's green identity:

| Token | Hex | Intended role |
|---|---|---|
| `--admin-bg` | `#0D1828` | Admin application background |
| `--admin-header` | `#14263D` | Sidebar and header |
| `--admin-panel` | `#1C324D` | Cards and panels |
| `--admin-primary` | `#4F9BD9` | Primary blue actions |
| `--admin-accent` | `#E8B84F` | Gold accent and focus |
| `--admin-text` | `#F5E9CD` | Primary text |
| `--admin-border` | `#355575` | Borders and dividers |
| `--admin-input` | `#101F32` | Inputs, selects, and textareas |

Admin operators identify participants with NIK or nickname. The server resolves internal UUIDs, database primary keys, public IDs, and generated activity IDs; those values are not routine human-facing form inputs.

Check contrast for every semantic pairing; pixel styling never overrides readable text, visible focus, or error clarity.

## Visual language

- Use crisp, hard-edged pixel borders, stepped corners, tile-like surfaces, and restrained 16-bit texture.
- Preserve crisp rendering for pixel assets with `image-rendering: pixelated` where appropriate.
- Prefer SVG or original pixel assets for icons; never use emoji as interface icons.
- Use a pixel-inspired display treatment for headings only when readability remains strong; use a readable sans-serif/system face for body copy.
- Keep spacing and controls modern: base text at least 16px, line-height near 1.5, and touch targets at least 44x44px.
- Use subtle sprite-frame or state animations, 150–300ms transitions for UI feedback, and a reduced-motion fallback.
- Avoid gradients, glassmorphism, excessive blur, generic dashboard cards, and decorative motion that competes with task completion.

## Component rules

- Buttons, tabs, badges, cards, dialogs, status banners, and navigation share tokenized pixel borders and state styles.
- Every interactive element has keyboard focus, a visible state change, and a non-color-only status cue.
- Mobile layouts are primary; validate at 375px, 768px, 1024px, and 1440px without horizontal scrolling.
- Preserve existing approved layouts and visual characteristics. Any redesign outside the active sprint requires owner approval.

## Pre-delivery checklist

Sprint 3A implementation uses centralized CSS tokens in `frontend/src/prototype/prototype.css`, reusable prototype components in `frontend/src/prototype/Prototype.tsx`, and ignored local-only ORA images/font prepared by `scripts/prepare-local-ora-assets.ps1`. The owner-approved identity and eight palette values above remain authoritative. Public builds use placeholders until image redistribution is approved.

- [ ] UI/UX Pro Max guidance applied and reported.
- [ ] ORA tokens used; no unrelated palette introduced.
- [ ] Original ORA assets preserved or their absence explicitly documented.
- [ ] No proprietary game assets used.
- [ ] Contrast, focus, labels, keyboard access, and reduced motion reviewed.
- [ ] Touch targets are at least 44x44px.
- [ ] Mobile and desktop rendered screenshots inspected.
- [ ] No horizontal overflow or clipped content.

## Owner-approved Sprint 3A revision

The owner accepted the revised prototype on 2026-12-22. The original OTO Runners Adventure logo is centered on Login, with matching pixel typography. The header pairs the original ORA app icon with the adventure title. `#0E2118` is the dominant brand green; `#163828` is the raised selected navigation state. Gold XP/reward accents, dark panels, and the five raised navigation controls are locked. See `docs/design/APPROVED_VISUAL_BASELINE.md`.

## Visual Sprint 01 — Orathia Emerald

Use this participant-facing extension for the Home visual foundation. It is an additive visual direction, not a gameplay or brand replacement.

| Token | Hex | Role |
|---|---|---|
| `--orathia-background` | `#142E2A` | page background |
| `--orathia-surface` | `#1E4038` | main card |
| `--orathia-raised` | `#2E594A` | raised surface and muted border |
| `--orathia-accent` | `#43C6B4` | primary action and active navigation |
| `--orathia-progress` | `#8DDA78` | XP progress and success |
| `--orathia-achievement` | `#F6C65B` | level, award, and pending emphasis |
| `--orathia-text` | `#FFF3DB` | readable text |
| `--orathia-danger` | `#FF8379` | error and danger |
| `--orathia-card-border` | `#78C796` | participant card border and stepped corners |

Orathia pages use the existing licensed pixel font for short headings and the existing readable sans-serif for body copy and values. Preserve five navigation items in this order: Home, Quest, Run, Guild, You. Use the supplied Trail Runner sheet at 64×64 frames, define Idle/Walk/Run animations, run Idle on Home, pause when hidden, honor reduced motion, destroy Phaser on unmount, and provide a static fallback. Reference screenshots are visual references only and must never become flat dashboard backgrounds.

### Card background correction v1.1

Home Activities, Distance, Time, Level Progress and Event Attendance cards use the new `frontend/src/assets/orathia/backgrounds/cards/card-bg-*.png` artwork as CSS `background-image` layers. Keep text, values, progress, buttons and borders as live UI; do not render the old `decor-*` cutouts as foreground images. Right-align the artwork, use a surface-colored readability fade over it, and remove sticker halos or stacked card outlines. Compact stat cards may use `cover`; wide level/event cards should keep the art right-aligned with `auto 100%`. Crop or reduce the art on narrow screens whenever needed to preserve normal-text contrast and readable values.

Home participant cards use the mint `--orathia-card-border` token with stepped pixel/chamfer corners. Keep one visible border, no rounded corners and no neon outer shadow; Admin Center and non-participant surfaces are unchanged.

## Visual Sprint 02 — Quest Scenic Mission Cards

The participant Quest Board uses `frontend/src/assets/orathia/quests/quest-header.png` for its banner and the individual `quest-*.png` panoramas for reusable mission cards. Map the structured `quest_type` exactly (`DISTANCE`, `RUN_COUNT`, `DURATION`, `RUN_DAYS`, `STREAK`, `XP`, `GUILD_DISTANCE`); unknown types fall back to the Orathia surface. Keep the panorama in the upper card area with a surface fade, then show live title, period, progress/target, percentage, status, reward XP and the existing claim action. Preserve the four All/Daily/Weekly/Monthly filters and all claim eligibility/feedback logic. No mockup screenshots, sticker images, white halos, stacked borders, backend changes or Phaser instances on Quest.

## Visual Sprint 03 — RUN Adventure Scenic Import Cards

The participant RUN page uses the real environment assets below as CSS background layers. The header keeps a dark text-safe left zone; Activity Import and Latest Submission use compact scenic strips that fade into opaque Orathia surfaces. Do not render these files as foreground images or use the approved reference screenshot as a UI background.

| Surface | Asset |
|---|---|
| RUN header | Plain Orathia gradient (`run-header.png` retained as pack reference only) |
| Strava Activity Import | `frontend/src/assets/orathia/environments/run-import.png` |
| Latest Submission | `frontend/src/assets/orathia/environments/run-finish.png` |

React remains the owner of real participant data, URL validation, submit/loading state, status badge/message, feature flags, View Activity navigation and all existing Strava import behavior. Keep the input and actions on readable opaque surfaces, preserve 44px controls and no horizontal overflow at 360/390/430px portrait widths. Use Orathia `#142E2A`, `#1E4038`, `#2E594A`, `#43C6B4`, `#8DDA78`, `#F6C65B`, `#FF8379` and `#FFF3DB`; pending is gold, success green and failure coral. Preserve Live Run, Activity Import, Attendance, OCR, Activity History, duplicate protection and background worker behavior. No backend, database, queue, auth, XP, quest, reward or Admin Center changes. Avoid stickers, white halos, stacked borders and Phaser on RUN.

## Visual Sprint 04 — Guild Hall Dynamic Ranking Cards

The participant Guild Hall uses `frontend/src/assets/orathia/environments/guild-hall.png` as one integrated CSS background layer for the My Guild hero panel. Position the clubhouse to the right and fade it into the dark emerald surface so the live guild name, emblem and three statistics remain readable. Global Ranking, Guild Ranking and Guild Members use solid Orathia panels with the existing dynamic rows and columns. Do not use the reference screenshot as a flat UI background or render the panorama as a sticker.

Preserve the existing `api.guild()` and `api.leaderboard()` behavior, My Guild / Global Ranking / Guild Ranking tabs, emblem data, real member ordering, current-user ranking highlight, loading/error/no-guild semantics and responsive table behavior. Use the established Orathia tokens only, keep one visible border, 44px tab targets, long-name wrapping, large-value safety and no horizontal overflow at 360px, 390px or desktop widths. No backend, Admin Center, membership, XP, reward, navigation or Phaser changes.

## Shared participant pixel frame

### Asset performance and PWA loading

Use WebP for scenic environments and quest/card panoramas after visual review, preserving source dimensions, aspect ratio, crop and transparency. Keep original masters in `_design`; do not ship duplicate PNG and WebP files when only the optimized reference is needed. Practical targets are 80–150 KB for panoramas and 20–60 KB for card backgrounds. Keep the manually polished Trail Runner spritesheet and the five legacy navigation icons as lossless PNG with exact frame dimensions, pixel colors and transparency.

Use route-level React code splitting for participant and Admin Center pages when safe. Keep critical above-the-fold Home artwork eager. Dynamically import Phaser only in `PhaserRunner`, produce one shared Phaser runtime chunk, and preserve idle/walk/run, reduced motion, visibility pause, cleanup and static fallback. Never mask a large-chunk warning only by increasing its threshold.

Budgets are initial Home frontend transfer <=1 MB compressed where feasible, LCP <=2.5 s on the defined profile where feasible, and total shipped visual assets <=3 MB. Report measured exceptions. The versioned service worker uses network-first navigation with cached-shell fallback and cache-first behavior for requested hashed static assets. Exclude `/api/`, credentials, private/local assets, non-GET and cross-origin requests from caching.

Use `frontend/src/styles/ora-pixel-frame.css` and the `ora-pixel-frame` class for the outer participant card hierarchy across HOME, QUEST, RUN, GUILD and YOU. Home Adventurer Card, Level Progress, statistic cards, Event Attendance, Quest mission cards, Run feature/submission cards, Guild cards and YOU RPG Stats share this frame for identical stepped corners, emerald double-line border, corner glints, surface tone and border weight. Keep artwork and live content in a nested surface layer with no nested pixel frame or duplicate border.

Home scenic cards use a separate absolute artwork layer at `inset: 2px`, above the frame surface and below live content. Text and controls use `z-index: 1`, while frame glints remain above the artwork. Keep readability gradients on the left text zone and preserve clear scenery on the right. Avoid artwork backgrounds on padded content surfaces, which create gaps before the inner frame.
Panel-based cards should use `frameContent` and, only for scenic cards, `frameArtworkClassName`; this keeps the shared frame, artwork layer and live content consistent. Empty and conditional main cards follow the same rule. Inputs, buttons, progress bars, tabs, table rows and stat tiles are nested content and must not receive another frame.

## Visual Sprint 05 — YOU Profile Pixel Frame and Trail Runner

The participant YOU page keeps its existing identity, nickname save, logout, Adventure Log filters/statuses/rows and real values. Use the brighter `frontend/src/assets/orathia/environments/profile-stage.png` from `ORA-You-Brightness-Fix-v1.1` as one integrated Identity-card scene. Its baked text-safe fade belongs on the left, with live identity copy there and the animated Trail Runner on the right over the stone path. Apply the reusable `frontend/src/styles/ora-pixel-frame.css` stepped frame to the Identity, RPG Stats and Adventure Log outer cards. Do not add an inner border, opacity, brightness filter or full-width dark scrim over this scene. Nested stat tiles and activity rows remain simple dividers.

Reuse the existing `PhaserRunner` adapter and latest manually polished `trail-runner` spritesheet/metadata for one idle character in the Identity card. The same asset serves idle, walk and run animations without regeneration or overwrite. Preserve lazy loading, reduced-motion behavior, visibility pause, destroy-on-unmount and static fallback. Phaser remains transparent and the sprite remains untinted. Do not add equipment/customization UI or extra Phaser renderers. The five participant navigation icons are locked to legacy `/local-ora-assets/home.png`, `quest.png`, `run.png`, `guild.png`, `you.png` with HOME, QUEST, RUN, GUILD, YOU labels. This override applies globally and supersedes mockup/new icon suggestions. Validate portrait 360/390 and desktop, no overflow, 44px controls, and unchanged Home/Quest/Run/Guild behavior.

## Character System V1 — data-driven cosmetic evolution

Character System V1 is the approved additive extension for participant cosmetics. It supersedes the earlier YOU note that prohibited customization UI, while preserving the existing five-item navigation, page composition, XP/level rules and all non-cosmetic behavior. React owns the Wardrobe, live data, controls and accessibility; the renderer is a lightweight transparent CSS layer and does not add Phaser, companions, maps or gameplay systems.

Use stable evolution IDs and the active Evolution Master for names, level ranges, theme colors, sprite paths and visual effects. Initial ranges are novice-adventurer (1–9), adventure-runner (10–24), crimson-guardian (25–49, red-foot-aura) and orathian-champion (50+, gold-body-aura + star-glow). Ownership is persistent and idempotent; AUTO follows the active level range, while CUSTOM may equip an owned available character. Disabled or unavailable costumes fall back to the latest available evolution without deleting ownership.

The supplied `_design/ora-character-v1` pack is the source for `frontend/src/assets/orathia/characters/v1/`. Its four 543×724 transparent sprites and three separate effect layers share a feet baseline. Use `CharacterRenderer` with independent sprite/effect layers, `image-rendering: pixelated`, reduced-motion support and no full-card darkening. Admin Character Management uses draft → Preview → Apply, validates complete non-overlapping ranges atomically, reports affected participants and records audit history; drafts never affect participants.

## Character Animation V2

The supplied `_design/ora-animation-v2` pack adds four 6×3 transparent atlases with four IDLE, six WALK and six RUN frames per character. Runtime uses transparent WebP atlas conversions in `frontend/src/assets/orathia/characters/v2/atlases/` and keeps the original PNG atlases and aligned frames in `_design` as source. The renderer falls back to the V1 static sprite when a stable character ID has no animation atlas.

CharacterRenderer supports IDLE, WALK and RUN, LEFT and RIGHT facing, configurable speed, direct frame updates through one requestAnimationFrame controller per visible character, visibility/offscreen pause and reduced-motion fallback. Home loops IDLE 3 seconds, WALK 3 seconds and RUN 4 seconds with bounded scenic-path movement. Wardrobe previews the selected animation. YOU remains IDLE. The user-redesigned V1 aura assets remain the source of the gold body aura, red foot aura and hat star, and all aura layers move and mirror with the character.

# ORA_NEXT-G Design System Master

Status: owner-approved permanent brand identity
Approved: 2026-12-22

This file is the source of truth for all future ORA_NEXT-G frontend work. Page-specific design files may refine layout or interaction, but may not replace this identity without explicit owner approval.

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
| `--ora-forest` | `#0E2118` | Approved primary ORA green |
| `--ora-forest-raised` | `#163828` | Selected raised navigation state |
| `--ora-classic-red` | `#E52521` | Danger and error only |
| `--ora-sky-blue` | `#049CD8` | Information, sky, links, navigation accents |
| `--ora-grass-green` | `#43B047` | Approved retro palette token |
| `--ora-coin-gold` | `#FBD000` | XP, rewards, achievements, primary highlight |
| `--ora-brick-orange` | `#E87D2B` | Secondary action, warm emphasis, active affordance |
| `--ora-earth-brown` | `#8B4513` | Ground, dividers, legacy/earth surfaces |
| `--ora-warm-cream` | `#FFF4D6` | Main readable surface, paper/parchment panels |
| `--ora-pixel-black` | `#202020` | Text, outlines, deep background, pixel borders |

Recommended semantic aliases:

```css
:root {
  --ora-forest: #0E2118;
  --ora-forest-raised: #163828;
  --color-primary: var(--ora-forest);
  --color-info: var(--ora-sky-blue);
  --color-success: var(--ora-grass-green);
  --color-reward: var(--ora-coin-gold);
  --color-secondary: var(--ora-brick-orange);
  --color-earth: var(--ora-earth-brown);
  --color-surface: var(--ora-warm-cream);
  --color-ink: var(--ora-pixel-black);
}
```

Owner-approved Sprint 3A baseline: use legacy Flutter forest `#0E2118` and forestLight `#163828` (`lib/core/theme/ora_theme.dart`, `OraColors.forest` / `forestLight`) for dominant ORA interactive styling. Reserve Classic Red for danger and errors.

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

# Dual Element Storm Aura V2

## Source assets

The supplied pack in `_design/ORA_Dual_Element_Storm_Animation_V2` is used directly. Each variant is an 8-frame, 4x2, 320px-frame spritesheet at 10 FPS with the pack's `behind_character` recommendation and transparent pixels preserved.

| Cosmetic ID | Display name | Slot | Asset |
| --- | --- | --- | --- |
| `storm-verdant-tempest` | Emerald Tempest | `STORM_AURA` | `auras/v2/storm-emerald-tempest.png` |
| `storm-inferno-tempest` | Astral Tempest | `STORM_AURA` | `auras/v2/storm-astral-tempest.png` |

## Rendering contract

- Storm is rendered as a separate external layer behind the character and body cosmetics.
- The default database scale is `1.10`, bounded to `1.00–1.20` in Admin Center and backend validation, and measured against Circular Shield's visual diameter.
- The storm layer uses the supplied 4-column by 2-row atlas, loops continuously at 10 FPS, and keeps its animation clock independent from Idle, Walk, and Run transitions.
- Circular Shield remains an independent body-aura layer and can render at the same time.
- Admin Center controls active state, minimum level, rarity, scale, offsets, animation FPS, loop state, opacity, layer, and display order through the existing cosmetic catalog.

## Wardrobe

Wardrobe exposes Storm Aura as a compact slot with `None`, unlocked state, selected/equipped state, a three-column bottom-sheet grid, temporary preview, Cancel restore, and Confirm Selection persistence. The sheet was checked at 360, 375, 390, 412, and 430px portrait widths for horizontal overflow and bottom-sheet bounds.

## Local visual evidence

Generated screenshots are kept locally under `docs/design/screenshots/local/storm-aura/`:

- `storm-only.png`
- `shield-only.png`
- `storm-plus-shield.png`
- `astral-plus-shield-crown.png`
- `emerald-shield-scale-100.png`, `emerald-shield-scale-110.png`, `emerald-shield-scale-120.png`
- `astral-shield-scale-100.png`, `astral-shield-scale-110.png`, `astral-shield-scale-120.png`
- `wardrobe-390-storm.png`
- `wardrobe-390-storm-sheet.png`
- `evolution-1.png` through `evolution-4.png`

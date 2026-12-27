# Dual Element Storm Aura V1

## Source assets

The supplied pack in `_design/ORA_Dual_Element_Storm_Animation_V1` is used directly. Each variant is an 8-frame, 4x2, 320px-frame spritesheet at 10 FPS with the pack's `behind_character` recommendation and transparent pixels preserved.

| Cosmetic ID | Display name | Slot | Asset |
| --- | --- | --- | --- |
| `storm-verdant-tempest` | Verdant Tempest | `STORM_AURA` | `auras/v2/storm-verdant-tempest.png` |
| `storm-inferno-tempest` | Inferno Tempest | `STORM_AURA` | `auras/v2/storm-inferno-tempest.png` |

## Rendering contract

- Storm is rendered as a separate external layer behind the character and body cosmetics.
- The default database scale is `1.50`, making the storm field visibly wider than Circular Shield without a second CSS stretch.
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
- `inferno-plus-shield-crown.png`
- `wardrobe-390-storm.png`
- `wardrobe-390-storm-sheet.png`
- `evolution-1.png` through `evolution-4.png`

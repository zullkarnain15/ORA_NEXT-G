# ORA NEXT-G Head Effects V1

The supplied Halo and Inferno Crown sprite sheets are integrated as the
`HEAD_EFFECT` cosmetic slot. They remain separate from the 20 `BODY_AURA`
entries and are rendered by the same character animation loop.

## Catalog

| ID | Display name | Asset | Default scale | Default offset Y |
| --- | --- | --- | ---: | ---: |
| `halo-blue` | Celestial Blue Halo | `head-effects/halo-blue.png` | 0.45 | -80px |
| `halo-gold` | Divine Gold Halo | `head-effects/halo-gold.png` | 0.45 | -80px |
| `crown-inferno` | Inferno Crown | `head-effects/crown-inferno.png` | 0.42 | -66px |

The supplied 6x4, 24-frame atlases loop at 12 FPS. The defaults were checked
against the character sprite bounds in a 390px portrait render; Admin Center
can change scale, opacity, offsets, FPS, loop, and layer without a frontend
constant.

## Architecture

- Migrations `0010_head_effect_cosmetics_v1` and
  `0011_head_effect_float_alignment_v2` and `0012_head_crown_v2` add the catalog slot/order fields,
  participant head-effect equipment fields, the three catalog rows, and their
  floating head anchor defaults.
- `CharacterRenderer` renders a square head-effect frame above the character
  and keeps it inside the animated actor so Idle, Walk, Run, and auto-sequence
  movement stay aligned.
- Wardrobe uses one compact Head Effects slot and the existing bottom sheet.
  Selection is preview-only until Confirm; Cancel restores the snapshot.
- Admin Aura Management filters and edits `HEAD_EFFECT` rows using the same
  database-backed visual configuration workflow.

## Local visual evidence

Generated with the local Vite application and synthetic visual fixture because
the browser access host was unavailable in this session:

- `docs/design/screenshots/local/head-effects/wardrobe-390-head-effects.png`
- `docs/design/screenshots/local/head-effects/wardrobe-390-head-effect-sheet.png`
- `docs/design/screenshots/local/head-effects/halo-blue.png`
- `docs/design/screenshots/local/head-effects/halo-gold.png`
- `docs/design/screenshots/local/head-effects/crown-inferno.png`
- `docs/design/screenshots/local/head-effects/head-transition-00.png` through
  `head-transition-23.png`
- `docs/design/screenshots/local/head-effects/head-effects-idle-walk-run.gif`

The GIF and source frame sequence cover Idle, Walk, and Run preview states.

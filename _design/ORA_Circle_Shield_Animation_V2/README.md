# ORA NEXT-G — Elemental Circle Shields V2

Four replacement assets for the Circle Shield category only.

| ID | Asset | Element |
|---|---|---|
| circle-blue | sprites/circle-blue.png | Tidal Aegis (water) |
| circle-green | sprites/circle-green.png | Verdant Aegis (nature) |
| circle-red | sprites/circle-red.png | Inferno Aegis (fire) |
| circle-gold | sprites/circle-gold.png | Divine Aegis (legendary lightning) |

## Atlas contract
- RGBA PNG, transparent center and exterior.
- 1536 × 1024 px atlas, 6 columns × 4 rows.
- 256 × 256 px each frame; 24 unique frames, row-major, zero-based.
- 12 fps (83.333 ms/frame), 2 seconds per loop. Clockwise full rotation, 15° per frame.
- No replicated terminal frame: loop frame 23 → 0.
- Centered pivot (0.5, 0.5), render behind the full-body character.
- Generated from approved master artwork using rotation and periodic polar deformation; not independently hand-drawn or simulated fluid frames.
- GIF previews are dark-matte demo only; use PNG atlas in production.

Frame coordinates: sx = (frame % 6) * 256; sy = floor(frame / 6) * 256.
Do not apply an additional CSS rotation to an already animated atlas. Use one shared clock or existing animation runtime. For smaller cards, scale the rendered sprite proportionally; keep character and aura centered on same pivot. Avoid blur and excessive glow.

## Integration notes (future application update)
- Audit existing Circle Shield IDs and their unlock, ownership and equip records first.
- Replace the four old Circle Shield assets in place or map existing IDs to new assets. Deactivate obsolete Circle Shield variants if necessary; preserve existing equipped/unlocked cosmetics and progression data. Do not remove any non-circle aura.
- Keep Admin Center settings and unlock rules configurable, not hardcoded.
- Legendary gold is the highest cosmetic tier; actual level thresholds remain Admin-configurable.
- Reuse same player animation API in Home, Wardrobe and preview. Verify idle/walk/run independently.
- Validate on portrait mobile at 360, 375, 390, 412 and 430px. Allow reduced-motion mode and pause animation when offscreen.
- Local testing only before user approves merge/deploy.

Open preview.html locally or inspect the GIF previews.

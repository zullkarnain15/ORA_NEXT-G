# ORA NEXT-G — Halo Animation V1

Two original procedural pixel-art halo sprites following the supplied cyan and gold reference designs.

- halo-blue: Celestial Blue Halo
- halo-gold: Divine Gold Halo

## Atlas specification

- RGBA PNG with transparent background.
- 1536 × 1024 atlas: 6 columns × 4 rows.
- 24 frames, each 256 × 256 px, row-major order.
- 12 FPS, 2-second seamless loop.
- Logical 128 × 128 pixel-art grid, nearest-neighbor 2× output.
- Traveling bright highlights, luminous ring, orbiting glints, rising sparkles and subtle vertical hover.
- The projected halo remains horizontal; do not rotate the flat texture.

## Placement

Use existing cosmetic animator. Position above the head using the character head anchor.
Atlas pivot: normalized (0.5, 0.55), corresponding to the ellipse center. The canvas includes room above for sparkles. Default render anchor: above_head.
Adjust visual size and offsets per character in Admin Center. Preserve the character silhouette and other equipped aura layers; allow halo-specific layering only if supported by existing cosmetic rules.
Set unlock level and other eligibility through Global Aura Management; no hardcoded level thresholds.
Register as HALO category or existing equivalent. Do not alter the Circle Shield or unrelated aura assets.
Preview GIFs use a dark background only for easy inspection; the production atlas is transparent.

Open preview.html after extracting the ZIP. No network required.
Frame source coordinates: x = (frame % 6) * 256; y = floor(frame / 6) * 256.
Do not add extra rotation or opacity blinking to the sprites.

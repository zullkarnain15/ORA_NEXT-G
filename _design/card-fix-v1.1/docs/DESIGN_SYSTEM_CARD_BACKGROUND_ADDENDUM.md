# Orathia Emerald — Card background correction v1.1
Approved direction: integrated pixel-art backgrounds; never use decorative sticker/cutout imagery with white edges. Preserve the established Orathia Emerald identity and palette. This addendum supersedes only the old decor-* usage instructions in DESIGN_SYSTEM.md.

## Replace
| Card | New file (frontend/src/assets/backgrounds/cards/) |
|---|---|
| Activities | card-bg-activities.png |
| Distance | card-bg-distance.png |
| Time | card-bg-time.png |
| Level Progress | card-bg-level.png |
| Event Attendance | card-bg-event.png |

All files are 766×339 opaque RGB PNGs. They contain background imagery only. All text, values, buttons, progress and borders must remain live React UI. Preserve the existing visual resources for rollback but stop rendering the old decor-* cutouts on Home.

## Integration
- Set image as a CSS background layer on the card, not an img element over content.
- Use existing --ora-surface as fallback. Use a left-to-right surface gradient over the art to maintain color continuity and legibility. Art occupies the right side; text/foreground occupies the left. The raster's exact green is not the CSS token; the gradient bridges this difference.
- Use background-position: right center; background-repeat: no-repeat; avoid stretching the art. For compact stat cards try background-size: cover; for wide event/level cards use a right-aligned layer with background-size: auto 100% and a surface-colored fade. Adapt in local visual QA.
- No white halo, no standalone sticker, no double border, no extra decoration layers. Keep existing pixel corner treatment only if it does not cause stacked outlines.
- Protect stat values such as 262.3 KM and 1820 MIN at 360/390/430px: choose a readable font size, wrap units if needed, reduce artwork visibility at narrower widths, and never let foreground text become hard to read. Background art may be cropped.
- Keep full event card copy/control legible; do not cover button, focus state or click target.
- Do not change Home hero, sprites, navigation, API, data, logic, Admin Center or production deployment. No merge to main. Review in local browser on feature/orathia-visual.

Example pattern (adjust to existing component/styles, avoid adding another redundant card wrapper):

```css
.ora-stat-card {
  background-color: var(--ora-surface, #1E4038);
  background-image: linear-gradient(
      90deg,
      var(--ora-surface, #1E4038) 0%,
      rgb(30 64 56 / 97%) 30%,
      rgb(30 64 56 / 82%) 58%,
      rgb(30 64 56 / 12%) 100%
    ), var(--ora-card-art);
  background-position: right center;
  background-repeat: no-repeat;
  background-size: cover;
}
```

Use actual CSS asset imports/URLs for --ora-card-art. Review chosen overlay and background sizes visually, especially since the image source is already shaded at the left. Retain real data and contrast. Use a stronger overlay or suppress art for the narrowest cards if needed.

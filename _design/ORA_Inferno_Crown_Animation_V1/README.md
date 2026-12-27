# ORA NEXT-G — Inferno Crown V1

Animated flaming gold crown, inspired by the supplied original visual reference. The master artwork is AI-generated from the reference; the animation is built procedurally from the edited master.

## Contents
- sprites/crown-inferno.png: production RGBA atlas
- master/crown-master.png: edited transparent source artwork
- previews/crown-inferno.gif: looping dark-matte preview
- preview.html: offline atlas animation
- manifest.json: animation metadata

## Atlas
1536 × 1024 px, 6 columns × 4 rows, 24 unique 256 × 256 frames in row-major order. 12 FPS, 2-second continuous loop. Flame turbulence, traveling gold highlights, floating embers and twinkling stars; crown body stays anchored. No extra rotation or blinking needed.

Frame coordinates: x=(index%6)*256, y=floor(index/6)*256.

## Integration
Register Inferno Crown as category CROWN (or existing head cosmetic category) in Global Aura Management. Align the bottom-center pivot (see manifest) with head-top anchor for each existing character variant, offset and scale configurable. Preserve independent idle/walk/run animation. Use the existing renderer; avoid adding an extra animation engine. Unlock threshold remains administrator-configurable. Do not alter other auras, ownership or deployment. Test locally.

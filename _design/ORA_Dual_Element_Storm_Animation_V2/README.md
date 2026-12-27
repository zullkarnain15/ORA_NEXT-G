# ORA NEXT-G — Golden Storm Aura V2

REPLACEMENT for the previous Storm Aura designs, not an additional asset collection.

- Emerald Tempest replaces Verdant Tempest: fine emerald/cyan dust, cyan micro lightning, long thin gold lightning.
- Astral Tempest replaces Inferno Tempest: fine violet/magenta/cyan dust, cyan micro lightning, long thin gold lightning.

Each variant contains 8 transparent PNG frames, a 4 × 2 spritesheet, and an animated WebP preview. Loop at 10 FPS initially.

## Integration and visual sizing

- Set the visible Storm Aura coverage to 100–120% of the existing Circular Shield visual diameter, default 110%. Do not interpret this as 110% of an arbitrary source image or already-scaled character. Preserve aspect ratio and center on the same visual center as the shield.
- If no shield is equipped, use the existing default shield reference dimensions for the character.
- Storm Aura remains independently equippable with Circular Shield and Body Aura. No AOE, ring, ground effect, or additional shield.
- Keep dust tiny; do not enlarge the lightning or apply heavy bloom.
- Existing unlock configuration and ownership/equip records must be preserved. Manifest IDs are suggested aliases based on V1 handoff; inspect actual IDs and map rather than creating duplicate cosmetics.
- Remove obsolete V1 visual assets from runtime only after checking references, migrating paths and validating both variants; do not delete unrelated cosmetics or participant records.
- Update Admin Center display names, preview, and scale settings; configurable unlock level.
- Validate rendering at 100%, 110%, 120%, with and without Circular Shield, and idle/walk/run on mobile.
- Generated frames need visual validation in-game; exact seam-free motion is not guaranteed. This manifest is handoff metadata, not a claim about the real app schema.

Extract into D:\ORA_NEXT-G\_design\ORA_Dual_Element_Storm_Animation_V2.

Approved static concept images are included for visual comparison only (opaque backgrounds); the cropped runtime alpha atlas is somewhat more subdued than these concepts. Check visibility at target sizes and tune opacity/contrast if appropriate, without enlarging particles.

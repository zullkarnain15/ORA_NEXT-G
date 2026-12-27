# ORA NEXT-G — Ethereal Storm Aura V4

FINAL APPROVED DESIGN DIRECTION: full-volume, translucent veil of energy, no large central hole, no bold outline. Two palettes: Emerald Tempest (cyan/mint/emerald and gold) and Astral Tempest (violet/cyan and gold).

This pack supersedes previous Storm Aura V1–V3 visuals. Retain existing actual cosmetic IDs and all unlock, ownership and equip state. Update existing entries; do not add duplicates. Remove only old runtime assets after reference migration and tests.

Each variant has 8 RGBA PNG frames (320 × 320), 4 × 2 PNG atlas, animated WebP preview. Row-major frame order, 10 FPS initially.

## Runtime placement
- Render as outer soft energy veil behind body, shield, halo; separate cosmetic slot (reuse existing).
- Width 100–120% of visible Circular Shield diameter; default 110%. When no shield is equipped, use the existing reference shield diameter.
- Height independent of width: bottom follows feet; upper edge extends a small distance above the highest equipped halo. Adjust height and anchor independently without widening the effect.
- Keep plasma translucent, not a solid flame. Initial opacity multiplier 0.5 (effective alpha = PNG alpha × runtime opacity). Tune with live character/scene and avoid accidentally making already-translucent art invisible. Target visual readability rather than a fixed pixel alpha.
- No central hole, no thick outline, no new shield/ring/AOE.
- Preserve existing unlocked items, Admin Center rules, and ownership. Expose scale/height/opacity preview controls if supported. Manifest IDs are suggestions, not known runtime IDs.
- Test Idle, Walk, Run, with and without shield and halo; check mobile portrait clipping, layering, visibility and smooth loop. Generated frames are not guaranteed perfectly seamless.
- Approved static image included only for reference (opaque background); runtime assets have alpha.
- Local testing first, no merge or deploy until approval.

Extract to D:\ORA_NEXT-G\_design\ORA_Dual_Element_Storm_Animation_V4.

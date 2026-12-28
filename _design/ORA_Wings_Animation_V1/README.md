# ORA_NEXT-G — Wings Animation V1

## Asset
Each cosmetic folder includes a 12-frame transparent PNG spritesheet (1408 × 1056, 4 columns × 3 rows), individual 352 × 352 PNG frames and a looping GIF preview (100 ms/frame). Read frames in row-major order. Use nearest-neighbor rendering and preserve alpha. The previews are generated animations based on the accepted reference designs, not skeletal rigs. Sparkles, feathers and glow are baked into single-layer frames for V1; separate effects are out of scope.

## Default hierarchy & scale
- Guardian: 80% of Divine visible wingspan (~89% of Elemental).
- Emerald/Frost Elemental: 90% of Divine.
- Divine Seraphim: 100%.
- Suggested Divine visible width: 1.6 × visible base character height (not including aura / halo / shield).
- Compute base render scale = (visible character height × 1.6 × relativeWidth) / sourceMaxVisibleWidthPx.
- Render full frame at 352 × scale. Do not size by the padded frame directly or apply the relative ratio twice.
- Anchor to the character's upper torso, behind the existing character sprite. Manifest anchors are initial approximations; verify together with character animation at actual mobile size.
- Keep wings visible beside the character, including when equipped with shield, two auras and head accessories. Adjust card stage bounds/placement without blocking navigation, clipping or covering text.

## Implementation prompt — reuse existing Aura Management
Project: D:\ORA_NEXT-G. Continue on the development branch; verify locally before merge/deploy.

1. Add WINGS as one independent equipment slot to the existing cosmetic catalog/ownership/equip system. Reuse existing API, admin config, permissions and validation as much as feasible. No separate Wings management subsystem and no duplicate tables unless a required existing schema change proves unavoidable.
2. Keep the existing Customize equipment cards: PRIMARY_AURA, SECONDARY_AURA, HEAD_ACCESSORY (Crown/Halo), add WINGS as the fourth slot. One cosmetic per slot. Preserve existing Title system separately if present; do not remove or modify it. Show locked/owned/equipped status and live preview, use the existing Confirm flow. Unequip/replacement only affects the selected slot.
3. Add Wings category/filter and all four asset entries to existing Admin Center Aura Management. Reuse unlock level, enable/disable, preview, ownership and catalog update controls. Allow per-wing width/height (independent), X/Y offset, opacity, animation speed, with sensible defaults from manifest. Unlock level configurable; do not invent fixed thresholds. Preserve IDs/ownership on future asset edits; use idempotent migrations.
4. Render Wings behind the character in the existing composite renderer, independent from both aura slots and Head Accessory. Reuse the existing frame-loop and lifecycle where possible. Anchor to the character shoulder area on idle/walk/run; V1 uses one flapping loop, not separate motion-specific artwork. No new gameplay buffs. No halo or ground ring.
5. Validate actual character previews, especially mobile portrait (360px and 375px), all four wings and their size hierarchy, including shield/aura/halo combinations, idle/walk/run, no clipping, no excessive overflow, transparent backgrounds, clear character visibility, no duplicate equip requests, backend ownership and unlock enforcement, admin persistence and live preview. Verify performance and reduced-motion behavior; use a static frame for reduced motion.
6. Report screenshots and tests. Do not merge or deploy until user approves.

The relative size defaults and initial anchors are design proposals, not yet verified in ORA's real renderer. All assets use single-layer animations.

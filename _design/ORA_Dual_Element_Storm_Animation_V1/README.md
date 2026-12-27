# ORA NEXT-G — Dual Element Storm Animation V1

Two dispersed lightning and particle body cosmetics:
- Verdant Tempest: cyan electrical sparks and green particles.
- Inferno Tempest: cyan electrical sparks and orange embers.

No concentrated ring, no shield, no ground circle, no AOE. The effect consists of separated storm fragments.

Each variant contains eight transparent 320 × 320 PNG frames, a 4 × 2 1280 × 640 PNG spritesheet, and animated WebP preview. Row-major frame order; suggested continuous 10 FPS playback.

Integration:
- Cosmetic BODY_AURA; map to existing cosmetic enum and ownership system.
- Suggested foot-relative anchor (0.5, 0.90) and behind-character rendering; tune scale and position with real character artwork.
- Unlock level configurable via Admin Center. No hardcoded level.
- Suggested rarity: Mythic, if supported by the existing rarity model.
- Test on idle, walk and run at portrait mobile size. Generated images require in-game review for loop smoothness.
- Manifest is handoff metadata, not the existing application API contract.

Suggested extraction path: D:\ORA_NEXT-G\_design\ORA_Dual_Element_Storm_Animation_V1

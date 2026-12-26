# ORA NEXT-G — Character Asset Pack V1
Four approved Orathia V3 character concepts, sliced from generated transparent PNG atlas. All character canvases: 543 × 724 RGBA, same nominal feet baseline; wizard hat and cape occupy additional space inside canvas. Effects are separate transparent PNG assets. Original PNGs included at full resolution, with no writing or ground.

Open preview.html locally after extracting the ZIP. It uses lightweight CSS animations (idle bob, foot aura pulse, gold aura pulse/drift, star twinkle), not hand-drawn multi-frame running sprites. No external dependencies. CSS placement and star alignment are starting values for testing inside real app; visual tune after integrating. Respect reduced motion. The preview does not require Phaser and does not connect to ORA production.

Initial master settings (configurable, not hardcoded in app):
- novice-adventurer: levels 1–9, blue.
- adventure-runner: levels 10–24, green.
- crimson-guardian: levels 25–49, red, red-foot-aura.
- orathian-champion: levels 50+, gold, gold-body-aura and star-glow.

Use stable IDs, make name/range/effects editable through Admin Center, and retain existing unlocked collections. CSS preview deliberately only displays example labels and base art. Actual participant UI and Admin API still need implementation.

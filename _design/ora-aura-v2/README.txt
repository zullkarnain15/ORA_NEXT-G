ORA NEXT-G | AURA V2
20 variants / 160 frames / 5 transparent PNG atlases

Each file: 1024 x 512 RGBA, 8 columns x 4 rows.
Frames: 128 x 128 pixels; column indices 0 through 7.
Rows top to bottom: Blue, Green, Red, Gold (indices 0 through 3).
Playback: 12 FPS, repeat indefinitely; pixelated / nearest-neighbor scaling.
For a desired row and frame, source rectangle is (frame*128, row*128,128,128).
Use aura-manifest.json for suggested anchors. Align each effect foot anchor
to the character's current ground position. Shield fits around the entire body;
adjust scale to match the actual sprite. For orbit/sparkle, use layer order
as a starting point; character integration and placement require local testing.
All effects are cosmetic only. No game logic is included.

Visual validation: exact frame dimensions, RGBA binary alpha, no edge clipping,
matching alpha masks between color variants, and prescribed RGB palettes.
Generated as original procedural pixel art. Preview GIF is a visual aid only.

# ORA Quest Board — Scenic Mission Cards v1.0

Owner-selected V2 direction. Extend the existing Orathia Emerald Design System. Keep shared Home palette, branding, typography, navigation and UI behavior. Do not add marketing copy or reintroduce "Legacy ORA Missions". Use existing logo and nav assets, not those embedded in the mockup.

## Asset registry
All files are opaque rectangular RGB PNGs (685 × 284 px), no UI text, border or cutout halo. Paths relative to frontend/src/assets/orathia/quests/.
- quest-header.png: Quest Board banner, dark left for heading.
- quest-distance.png: DISTANCE, SINGLE_RUN
- quest-run-count.png: RUN_COUNT, TOTAL_RUNS
- quest-duration.png: DURATION
- quest-run-days.png: RUN_DAYS
- quest-streak.png: STREAK
- quest-xp.png: XP
- quest-guild.png: GUILD_DISTANCE

Use actual structured Quest type from existing data, not title text or substring guesses. For unsupported/missing type use a neutral existing background or plain surface. Do not modify API schema or backend to add artwork.

## Layout and visual treatment
- Preserve header branding and bottom tabs; highlight Quest via the existing active state.
- Main header: compact full-bleed art, heading "QUEST BOARD" over left dark area; no unnecessary subtitle. Suggested mobile banner height 96–112 px with background-position right center and a dark left overlay if needed.
- Filters: All, Daily, Weekly, Monthly; existing selection logic and semantics. Teal selected, subtle moss outline inactive. All four fit at 360px; responsive compact text/padding, touch targets 44px.
- Cards: margin/inter-card gap 12–16px, one subtle stepped border, no double frame. Artwork is the full width of the card's upper section, approximately 112–148px tall on 390px phone. Use object-fit cover or CSS center/cover, clipped to border. No stickers, no standalone image floating near stats. Add dark bottom gradient into surface at the title region; wrap long names, reserving real line height. Prefer short period label only where useful, based on actual period.
- Lower section: flat dark forest surface; progress value and target to left, percent right, green progress bar, status and gold XP reward on bottom. Use actual values/units and safe clamping for bar width; handle zero or absent target safely. Example 16.31 / 20 KM = 81.55% (round to 82% for display).
- Keep existing claim affordance where claimable and all existing status text and behavior. Do not add Claim for unclaimable missions or change reward/XP semantics. Preserve loading/error/empty states.
- No hardcoded mission records, no banners with baked text, no Phaser instance required. Do not copy logo or nav icon from mockup.
- Test 1 and several real/synthetic missions at 360/390/430 px. Verify long titles, numeric readability, no horizontal scroll, no clipping, real status and claim behavior. Test filters. Verify accessibility contrast, responsive portrait, existing checks. Screenshot local actual UI.
- Keep Home, Run, Guild, You, admin, all backend/API and databases unchanged. Work only on feature/orathia-visual; no main merge or VPS deployment. Commit/push branch permitted.

Reference: reference/quest-v2-approved.png. Compare composition but implement real React controls and data. This package contains visual assets and guidance, not integrated UI code.

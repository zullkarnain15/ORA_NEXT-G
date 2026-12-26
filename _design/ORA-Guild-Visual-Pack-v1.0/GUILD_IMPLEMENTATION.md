# ORA Next-G — Guild Hall cosmetic update
Project: D:\ORA_NEXT-G | Branch: feature/orathia-visual
Approved reference: reference/guild-approved.png

## Scope
- Inspect repo state and existing Guild implementation. Continue existing cosmetic branch, preserve unrelated changes. Do not merge main or deploy VPS.
- Retain current logo, navigation icons, existing fonts, routes, translations, authentication, APIs, data, permissions and the current features of all three tabs: My Guild, Global Ranking, Guild Ranking. Do not change backend or add quests, new ranks, rewards, or membership behavior.
- Copy assets/environments/guild-hall.png to frontend/src/assets/environments/ (adapt to actual existing registry). Use as one shared background for all Guilds, not a screenshot.
- Main card: guild name and current emblem on left, scenic clubhouse on right, natural emerald fade into text-safe area. Dynamic guild data and emblem are HTML/React; artwork contains no data. Keep banner heights compact, ensure contrast, use CSS background positioning and overlay rather than stickers.
- Three equal stats in existing card: Members, Guild XP, Distance. Real values only; support large values and existing units. Use responsive typography and no horizontal overflow.
- Guild Members: clean solid card, existing columns Member, KM, XP, LV with existing rows and behavior. Preserve real ordering, pagination, and other behavior if present. Tab bars use existing active teal styles; Global Ranking and Guild Ranking use the same table/card styling, preserve actual columns, ranks and interactions. No invented data or empty new controls.
- Handle real loading, empty, no-guild, and error states without implying guild membership. Keep existing state semantics.
- Reuse DESIGN_SYSTEM.md tokens: background #142E2A, surface #1E4038, raised #2E594A, accent #43C6B4, progress #8DDA78, achievement #F6C65B, text #FFF3DB, danger #FF8379. No new palette. Use existing pixel heading font, cream body text, gold display values, teal active tabs with dark ink. Retain existing branding, no theme tagline.
- Mobile portrait first: 360px and 390px test. Tab labels remain legible; compact layout with equal-width tabs and wrapping if needed, minimum 44px touch target. Large row counts remain usable. No clipped table columns or text overlap; responsive desktop and safe bottom navigation.
- Append registry entry environments/guild-hall.png and Guild-specific rules to existing DESIGN_SYSTEM.md. Do not overwrite prior sections. No Phaser extension needed on Guild; retain Home Phaser as is.
- Local test: verify all three tabs, live data, no-guild/empty/error states, long names and large numbers, navigation, mobile and desktop, no console errors. Run existing frontend build and relevant tests; report omitted tests. Preserve Home, Quest, Run and Admin Center; no changes beyond cosmetics. Commit/push cosmetic branch only if ready. Provide local screenshot for review before merge.

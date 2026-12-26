# ORA Next-G — RUN visual update

Project: D:\ORA_NEXT-G
Branch: feature/orathia-visual
Scope: participant RUN page cosmetics only. Reference: reference/run-approved.png (user-selected scenic version). Preserve current Home, Quest, shared navigation, logo and fonts.

## Implementation
1. Inspect git status, existing branch, RUN page, actual asset registry and DESIGN_SYSTEM.md. Continue on feature/orathia-visual; if not present, create a new cosmetic branch from the appropriate existing revision after checking status. Do not reset or overwrite unrelated changes.
2. Copy the three assets in assets/environments/ to the matching frontend asset registry paths (frontend/src/assets/environments/ if unchanged). No screenshot as UI. React owns all DOM, real state, text and actions.
3. Header: compact RUN ADVENTURE title overlay, dark left text-safe zone, panorama on right, background run-header.png.
4. Import: full-bleed run-import.png only as a compact top strip (approx. 80–110 CSS px on mobile), dark gradient into card surface. Place real existing heading, label, link input, helper and action below; no image behind input. Teal filled submit button with dark ink, full width. Keep full Strava share text and URL validation exactly as existing.
5. Latest Submission: use run-finish.png as subdued right/top background, fade with surface gradient; never undercut text contrast. Existing actual activity name, status text, feedback and View Activity button. View Activity retains current destination and behavior. Green success, gold pending, coral failure. No invented success or extra activity fields. Preserve current wording for waiting/approval and do not block the user from leaving the page after submitting.
6. Use existing Orathia tokens: background #142E2A, surface #1E4038, raised #2E594A, accent #43C6B4, progress #8DDA78, achievement #F6C65B, text #FFF3DB, danger #FF8379. Keep existing nav icons, active Run style and shared styling. Do not replace logo or invent theme/tagline labels.
7. Use opaque rectangular scenic assets as CSS backgrounds; no white halos, sticker cutouts, stretching, or baked-in text. Adjust crop and overlay for 360/390px portrait and desktop. Keep illustrations compact rather than dominating form. Preserve minimum 44px touch targets, readable contrast, no horizontal overflow. No Phaser scene required for this functional page (Home implementation remains untouched).
8. Append RUN-specific guidance and asset registry entries to existing DESIGN_SYSTEM.md; do not replace existing documentation.
9. Preserve all feature flags, including conditional Live Run, Activity Import, Attendance, OCR if present. Don't add or enable disabled modules. No backend, DB, API, auth, Admin Center or queue changes.

## Acceptance
- Local RUN route renders using real data; compare screenshot to approved reference with compact scenic treatment.
- Test existing valid/invalid input, pending/success/error UI and View Activity route using existing local or mocked test fixtures; avoid actual unintended production import.
- Disabled modules remain hidden. No UI regressions Home or Quest.
- Run existing frontend build and relevant tests. Report any checks not run.
- Commit/push only cosmetic branch if successful, never merge main or deploy VPS. Show local screenshot and summary for user review.

## Asset registry
- environments/run-header.png — header track panorama
- environments/run-import.png — park promenade header strip
- environments/run-finish.png — finish gate background

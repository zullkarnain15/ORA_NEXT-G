# AGENTS.md

## Project rules

- Preserve existing ORA business logic and historical participant, activity, XP, level, quest, and attendance data.
- Keep production and development environments isolated.
- Never commit credentials, tokens, private keys, or production data.
- Prefer simple modular designs and minimize VPS resource consumption.
- Use mobile-first responsive design and keep development Windows-compatible and deployment Ubuntu-compatible.
- Prevent duplicate activities and duplicate rewards at both application and data boundaries.
- Add regression tests and explicit acceptance criteria for every sprint.

## Mandatory ORA_NEXT-G brand identity

The project owner approved this identity on 2026-12-22 and superseded the prior bright palette during Sprint 10 on 2026-12-23. It is the permanent visual direction for all future frontend work unless the owner explicitly approves a change:

- Art style: SNES 16-bit pixel art.
- Theme: retro RPG adventure with classic RPG gamification.
- Branding: original ORA identity and existing ORA visual assets.
- Animation: lightweight pixel-sprite animation where appropriate.
- Platform: modern mobile-first PWA; preserve responsive and accessible interaction.
- Palette tokens are extracted from the legacy Flutter theme (`D:\ORA-Development\ora_flutter\lib\core\theme\ora_theme.dart`): Forest `#0E2118`, Forest Deep `#09150F`, Forest Light `#163828`, Panel `#13281D`, Panel Alt `#1A3325`, Cream `#F4E7C5`, Cream Muted `#CDBF9A`, Gold `#E0A83A`, Orange `#D86F32`, Moss `#6F8F4E`, Outline `#6B5B32`, Success `#8CC36B`, Teal `#49B8A6`, and Rank Blue `#4D9DE0`.

Centralize these colors in reusable design tokens. Preserve the original ORA logo, application icons, guild emblems, mascots, badges, layouts, and visual characteristics wherever their source assets are available. Do not use proprietary Nintendo characters, sprites, artwork, or unrelated corporate SaaS styling.

The current source of truth is `design-system/ora_next-g/MASTER.md`. Any page-specific override must preserve the master identity. Do not redesign unrelated screens without explicit owner approval.

### Admin Center operational tokens and identifiers

The Admin Center uses the owner-locked dark navy operational palette, scoped only to `.admin-center`: background `#0D1828`, sidebar/header `#14263D`, card/panel `#1C324D`, primary blue `#4F9BD9`, gold accent `#E8B84F`, primary text `#F5E9CD`, border `#355575`, and input background `#101F32`. Participant application colors remain the ORA green palette above.

Admin workflows use NIK or nickname as the human-facing participant identifier. Internal UUIDs, database primary keys, generated activity IDs, and public IDs are resolved by the server and must not be routine operator inputs. Authorized admin views may display the full NIK according to role permissions.

## Scope guardrails

Do not access production systems or modify existing ORA repositories without explicit authorization. Migration work must begin with an audit, data mapping, and repeatable validation plan.

## Mandatory legacy business logic and gameplay parity

ORA_NEXT-G is a technology migration, not a gameplay redesign. The verified legacy ORA Flutter application, Google Apps Script backend, Admin Center, and documented legacy business rules are authoritative references for existing behavior.

- Preserve existing business rules, gameplay mechanics, participant progression, and historical records.
- Preserve XP formulas, level thresholds, quest types and periods, progress calculations, completion criteria, and reward mechanisms.
- Preserve guild rules, leaderboard calculations, activity validation, streak calculations, QR attendance, and attendance reward formulas.
- Do not introduce formulas, balancing rules, XP multipliers, or reward values without explicit project owner approval.
- Do not silently change legacy behavior during refactoring. Security, performance, integrity, or reliability improvements must not alter gameplay outcomes unintentionally.
- Verify implementations against legacy source-code evidence. Cite source files and relevant locations in parity documentation and tests.
- For each implemented business rule, add legacy-versus-new parity tests using identical synthetic inputs and compare outputs. Investigate and document every unexplained difference before acceptance.
- Treat ambiguous or conflicting legacy behavior as an owner decision requirement. Do not guess or select a new behavior silently.
- Do not implement gameplay or business features before their approved sprint scope. The parity requirement governs future implementations and does not authorize expanding the current sprint.

## Repository guidance

When `.codegraph/` exists, use CodeGraph before text search to understand or locate code. Keep generated artifacts and local secrets out of version control according to `.gitignore`.

## Mandatory tooling and audit workflow

- Use Ponytail FULL mode for development work: make the smallest complete change, inspect all affected callers and evidence, and record skipped checks and residual risks.
- Verify Context Mode with `mcp__context_mode__ctx_doctor` when a sprint requests a tooling check. Report warnings and required fixes; do not claim a clean setup when a check is not passing.
- Use CodeGraph before grep or broad file reads in any repository containing `.codegraph/`. If a repository is not indexed, report that fact and use targeted read-only inspection. Do not initialize an index unless the sprint explicitly requests it.
- Treat all legacy ORA repositories as read-only. Do not read `.env`, `.env.local`, credential stores, browser profiles, production exports, or runtime databases during an audit.
- Every significant audit finding must cite a source path and line range, or be explicitly marked NOT VERIFIED.
- Do not run live integrations, production writes, scraping, or migration jobs during source audits.
- Before committing, scan the staged file list and content for secrets and production data, verify `.gitignore`, and confirm the working tree is clean after the commit.

## Mandatory frontend/UI protocol

- Apply the UI/UX Pro Max skill for every frontend design, implementation, redesign, visual review, or hotfix.
- Establish or retrieve the design system before building individual screens; use reusable, independently editable React components.
- Validate mobile-first responsive layouts, accessibility, keyboard focus, contrast, 44px touch targets, reduced motion, and rendered screenshots at relevant viewports.
- Review actual rendered screenshots before declaring frontend work PASS. Report UI/UX Pro Max usage in every frontend sprint report.
- Preserve approved layouts and brand decisions. Obtain project owner approval before changing the established ORA_NEXT-G brand identity.


## Sprint 3A owner-approved visual baseline

The owner approved the revised six-screen Sprint 3A prototype in the Sprint 3B instruction on 2026-12-22. Sprint 3A is PASS for visual review. Preserve `docs/design/APPROVED_VISUAL_BASELINE.md` as the visual reference: original OTO Runners Adventure logo placement, Awan, original ORA icons, forest `#0E2118` primary and `#163828` selected navigation, gold accents, pixel typography, raised buttons, and approved Login, Home, Quest, Run, Guild, and Profile layouts. Red is for danger and errors. No change to this baseline without owner approval.

## Visual Sprint 01 — Orathia Emerald participant foundation

The approved Orathia Emerald handoff in `design-system/ora_next-g/MASTER.md` is the visual source of truth for this sprint and future participant visual work. It preserves the original ORA/OTO Runners Adventure identity, routes, labels, permissions, data, and five-item navigation. It does not change the Admin Center palette.

- Use the centralized Orathia tokens for participant UI: background `#142E2A`, surface `#1E4038`, raised `#2E594A`, accent `#43C6B4`, progress `#8DDA78`, achievement `#F6C65B`, text `#FFF3DB`, and danger `#FF8379`.
- Keep pixel display typography for headings and readable sans-serif typography for body copy and values. Use pixel-inspired borders, portrait-first layout, safe areas, 4/8/12/16/24px spacing, and 44px minimum touch targets.
- Keep the Orathia visuals additive: React owns navigation, text, cards, API data, permissions, and controls; Phaser is an optional visual layer only. Provide a static fallback, pause when hidden, respect reduced motion, and destroy the game on unmount.
- Use the supplied original assets from the handoff registry, never the reference screenshots as runtime backgrounds. Do not add urban-only taglines, equipment, inventory, battle systems, maps, or new business rules.
- Work locally on `feature/orathia-visual`. Do not merge to `main` or deploy to VPS without explicit owner approval.

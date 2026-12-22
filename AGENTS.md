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

The project owner approved this identity on 2026-12-22. It is the permanent visual direction for all future frontend work unless the owner explicitly approves a change:

- Art style: SNES 16-bit pixel art.
- Theme: retro RPG adventure with classic RPG gamification.
- Branding: original ORA identity and existing ORA visual assets.
- Animation: lightweight pixel-sprite animation where appropriate.
- Platform: modern mobile-first PWA; preserve responsive and accessible interaction.
- Palette tokens: Classic Red `#E52521`, Sky Blue `#049CD8`, Grass Green `#43B047`, Coin Gold `#FBD000`, Brick Orange `#E87D2B`, Earth Brown `#8B4513`, Warm Cream `#FFF4D6`, and Pixel Black `#202020`.

Centralize these colors in reusable design tokens. Preserve the original ORA logo, application icons, guild emblems, mascots, badges, layouts, and visual characteristics wherever their source assets are available. Do not use proprietary Nintendo characters, sprites, artwork, or unrelated corporate SaaS styling.

The current source of truth is `design-system/ora_next-g/MASTER.md`. Any page-specific override must preserve the master identity. Do not redesign unrelated screens without explicit owner approval.

## Scope guardrails

Do not access production systems or modify existing ORA repositories without explicit authorization. Migration work must begin with an audit, data mapping, and repeatable validation plan.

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


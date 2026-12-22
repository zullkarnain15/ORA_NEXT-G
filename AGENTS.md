# AGENTS.md

## Project rules

- Preserve existing ORA business logic and historical participant, activity, XP, level, quest, and attendance data.
- Keep production and development environments isolated.
- Never commit credentials, tokens, private keys, or production data.
- Prefer simple modular designs and minimize VPS resource consumption.
- Use mobile-first responsive design and keep development Windows-compatible and deployment Ubuntu-compatible.
- Prevent duplicate activities and duplicate rewards at both application and data boundaries.
- Add regression tests and explicit acceptance criteria for every sprint.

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


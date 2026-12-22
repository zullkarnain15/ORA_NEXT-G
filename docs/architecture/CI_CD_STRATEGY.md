# CI/CD Strategy

## Required checks

1. Secret and public-data scan.
2. Markdown/documentation validation.
3. Frontend format/type/lint/unit tests and production build.
4. Backend format/lint/type/unit tests and API contract tests.
5. PostgreSQL migration up/down or forward-compatibility tests on synthetic data.
6. Playwright smoke tests for login, session expiry, activity queue, quest claim, attendance, and Admin permission boundaries.
7. Dependency vulnerability review and artifact checksum.

## Deployment job

Deployment is manual/protected until Sprint 0.5 approval. It must verify SSH target, artifact checksum, backup freshness, disk/memory headroom, migration compatibility, and rollback artifact before changing production. GitHub Actions secrets are scoped to the environment and never printed.

## Rollback

Application rollback restores the prior immutable artifact. Database rollback uses backward-compatible migrations or restores a verified backup; destructive down-migrations are not assumed safe. Failed health/reconciliation gates stop release and preserve evidence outside the public repository.

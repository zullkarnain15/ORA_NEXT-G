# Environment Strategy

## Environments

| Environment | Purpose | Data | Runtime |
|---|---|---|---|
| Windows local | Daily development | Synthetic fixtures only | Vite, Python 3.12-compatible env, disposable PostgreSQL or CI service |
| CI | Repeatable validation/build | Synthetic fixtures | GitHub Actions services; no production secrets by default |
| Temporary test | Browser/device/integration tests | Sanitized/synthetic | Short-lived, isolated, destroyed after use |
| Staging | Optional, only if measured need/owner budget supports it | Sanitized data | Do not duplicate production permanently on 2 GB pilot |
| Production | Pilot service | Approved production data | Ubuntu systemd/Nginx/PostgreSQL; secrets out-of-band |

## Configuration and secrets

Commit `.env.example` placeholders only. Runtime values come from protected environment files/secret mechanisms. Separate credentials and databases by environment. Never copy production exports into local, CI, staging, or the public repository.

## Release flow

Windows/CI builds immutable frontend artifacts; CI runs tests/scans; a protected deployment job transfers approved artifacts; Alembic migration is a gated step; health/readiness and reconciliation checks follow; rollback uses the previous artifact and verified database recovery plan.

## Branching

`main` is the protected release branch. Work branches require review/CI. No direct production deployment from an unreviewed local worktree.

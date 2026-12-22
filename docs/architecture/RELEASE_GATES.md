# Release Gates

## Implementation gate

Required: CI green, no secrets/PII, migrations reproducible, API contracts tested, authorization tested, synthetic regression suite green, and rollback artifact available.

## Migration gate

Required: approved sanitized snapshot, identity mapping, XP opening-balance policy, duplicate/reward rules, rehearsal restore, reconciliation report, zero unexplained differences, and owner approval.

## Production release gate

Required: VPS baseline/security checks, DNS/TLS readiness, backup freshness and restore proof, disk reserve, memory/swap observation, deployment health/readiness, rate limits, logs redacted, and rollback window.

## Cutover gate

Required: read-only freeze, final immutable source snapshot, final migration checksum, reconciliation sign-off, STRAVA_SYNC retry/unknown-outcome plan, monitoring, owner approval, and a tested route-back procedure.

## Blockers

Any secret exposure, credential uncertainty without approved reset, unresolved critical identity conflict, duplicate reward possibility, failed restore, unexplained reconciliation difference, or untested rollback blocks release.

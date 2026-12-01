# Release configuration management

## Verified RC.3 production baseline (2026-12-01)

- Source: `release/v1.0.0-rc.3`
- Commit: `9804158cf17122cd1d92aa22904910e9d34341a7`
- Vercel deployment: `dpl_ErDHEXegx8DCMfirgfoc8CpW4iyC` (READY, production)
- Commit description: Compact queue ratings and entry attribution
- RC.4 branch created from this exact commit, not main.
- This identifies the deployed source; a clean rebuild has not yet been verified.

## Mandatory release gates

1. Record version, source branch, full commit SHA and immutable release tag.
2. Version application source, dependency lockfile, database schema and ordered migrations.
3. Record Node/package-manager versions, clean install/build/test commands and required environment variable names (never secret values).
4. Verify clean checkout and reproducible build; record test results and requirements traceability.
5. Record isolated preview database and deployment ID, source SHA, migration status and acceptance results.
6. Promote only after acceptance; record production deployment ID and source SHA. Preserve prior deployment and document database-compatible rollback and recovery steps.
7. Do not claim reproducibility until verified. Never assume main is the deployed baseline.

RC.4 scope: GitHub issue #1. Implementation and acceptance pending.

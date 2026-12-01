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

RC.4 scope: GitHub issue #1. See REQUIREMENTS.md for traceability.

## RC.4 build and preview

- Branch: `release/v1.0.0-rc.4`. Application and lockfile version: `1.0.0-rc.4`.
- Local tools: Node 24.22.3 and npm 11.19.1. From a clean checkout run `npm ci`, `npm test`, then `npm run build`.
- Runtime configuration: `DATABASE_URL`, `TMDB_READ_ACCESS_TOKEN`, and optional `OMDB_API_KEY`.
- Database migration order: `001_v1.sql`, `002_rc3_ratings.sql`, `003_rc4_comment.sql`. For an existing RC.3 database, apply only migration 003.
- Isolated Neon branch: `preview-v1-rc4` (`br-hidden-scene-awj3elhb`). Migration 003 preserved all six copied queue entries.
- The comment migration is additive. If rolling back the app, retain the column and its data. RC.3 does not require the column for writes.
- Local validation: 56 automated checks passed and the optimized Next.js build succeeded. Preview configuration and user acceptance are pending.

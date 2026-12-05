# BOMI-IMPL-015 — actual test results

Date: 5 December 2026. Handback status: **IMPLEMENTED. NOT ACCEPTED.** These are local code checks plus disposable PostgreSQL 16.16 verification only. No hosted Supabase/Supavisor/PgBouncer, live/shared database, cloud, migration, deployment, PWA, or accepted-record verification was performed.

## Commands and observed results

1. `corepack pnpm -r --if-present typecheck` — **PASS**, exit 0; 8 of 9 workspace projects in scope, all typechecks + Prisma schema validation done.
2. `node_modules/.bin/eslint .` — **PASS**, exit 0, no warnings/errors.
3. `node_modules/.bin/jest --runInBand` — **PASS**, exit 0; **24 suites passed, 2 skipped; 80 tests passed, 11 skipped**. The two skipped suites are real-PG suites without `DATABASE_URL_APP` in plain Jest, not failures.
4. `node scripts/database/run-isolation.mjs` — **PASS**, exit 0; fresh disposable **PostgreSQL 16.16** migration chain + policies; `tenant isolation: passed`; `session lifecycle: passed`. Existing `authority_limits` remains `not_enforced`, RLS/tenant/permission and R9 negative checks retained. No R9 closure inferred.
5. `node scripts/database/run-core-api-isolation.mjs` — **PASS**, exit 0; fresh disposable **PostgreSQL 16.16**; **2 suites passed; 11 tests passed**. Includes accepted IMPL-014 Core API 9/9 + IMPL-015 real-PG contracts, authorised `bomi_app`, tenant/permission refusal, strict input, Finance/Procurement/Inventory/Assets, F&B catalogue/production/waste/settlement, no read-permission implication, no raw DB leakage.
6. `DATABASE_URL=<non-live placeholder> database/node_modules/.bin/prisma validate` from repository root with `--schema=database/prisma/schema.prisma`, equivalently `node_modules/.bin/prisma validate` from `database/` with `DATABASE_URL` set — **PASS**, `The schema ... is valid`. Prisma validation does not connect to or modify a DB. Also repeated as part of workspace typecheck.
7. `node_modules/.bin/prettier --check <all IMPL-015 changed files>` — **PASS**; `git diff --check` — **PASS**. No unrelated file is reformatted by this package.

Focused real-PG run inside item 5: `apps/server/test/business-control-food-http-database.spec.ts`. Unit/OpenAPI contract: `apps/server/test/business-control-food-api.spec.ts`. No test was changed to hide a failure. No accepted test/fixture/migration record was weakened.

## Development finding corrected

Initial direct `INSERT … RETURNING id` failed PostgreSQL RLS when write permission was granted but read permission was not. The implementation now uses server-generated non-client UUIDs and no `RETURNING`, preserving “write permission does not imply read”. The real-PG regression proves created IDs and tenant/permission behavior. No database policy or accepted schema was changed. Temporary diagnostics used while diagnosing the test harness were removed.

## Remaining genuine blockers

None for local implementation handback. Owner acceptance is not claimed. R9 hosted verification and all listed inherited residuals remain open; no actual Supabase staging is available. Later operational PWA, D Sams deployment, live R2/`pgmq`, authority-limit activation, and other deferred work require separate scope. `BOMI-IMPL-015` does not close R9 or any residual.

# BOMI-IMPL-016 — actual test results

Date: 5 December 2026. **IMPLEMENTED. NOT ACCEPTED.** Local disposable verification only; no hosted Supabase/Supavisor/PgBouncer, live/shared DB, cloud, credential provisioning, staging/production deployment, D Sams, or Git operation.

## Commands / observed results

- `corepack pnpm -r --if-present typecheck` — **PASS**, exit 0; 8 workspace projects; server/web + packages + Prisma schema; no test claimed for skipped apps.
- `node_modules/.bin/eslint .` — **PASS**, exit 0.
- `node_modules/.bin/jest --runInBand` — **PASS**; **24 suites passed, 2 skipped; 80 tests passed, 11 skipped**. The skipped suites require real PG and run separately below; none silently counts as passed.
- `node scripts/database/run-isolation.mjs` — **PASS**; fresh disposable **PostgreSQL 16.16**; tenant isolation, role/RLS, append-only, permission, R9 regression, **session lifecycle** passed. `bomi_app` non-superuser/no-BYPASSRLS; no hosted proof.
- `node scripts/database/run-core-api-isolation.mjs` — **PASS**; **2 suites / 11 tests**; accepted Core API + Business/F&B + **IMPL-016 read/stock-level/effective-permission** checks; real `bomi_app` transactions and no read-from-write inference.
- Prisma `validate` (`database/node_modules/.bin/prisma validate`, non-live `DATABASE_URL`, correct `database/prisma` schema) — **PASS**; workspace typecheck also validates schema. `corepack pnpm db:validate` was not used because its nested `pnpm` lookup is unavailable in this environment; direct Prisma execution passed. No schema/Prisma migration change.
- `apps/web/node_modules/.bin/next build` in `apps/web` — **PASS**; production compilation, lint/types, page data; **15 generated routes** (actual output: 8 dynamic workspaces + login + 4 API + manifest + not-found); no hosted deployment.
- Baseline Playwright `PLAYWRIGHT_CHROME=chrome node_modules/.bin/playwright test` in `apps/web` — **PASS, 2 tests**; original proposition + no fabricated figures + web health; no skipped tests.
- Operational Playwright `PLAYWRIGHT_CHROME=chrome node_modules/.bin/playwright test --config=playwright.operational.config.ts` — **PASS, 2 tests**; real Next app + disposable local HTTP backend (not BOMI mock data); HS256 session check, httpOnly token cookie, no rendered token, real `/api/session`, real `/api/bomi` proxy, `x-bomi-request`, safe strict `workflow.submit`, no client actor/tenant/owner/submittedBy/role injection, backend `x-tenant-id`, refreshed success; responsive 390px unavailable-not-empty + no invented action. **No test inside BOMI substitutes fabricated data.**
- `node_modules/.bin/prettier --check` on IMPL-016 changed files — **PASS**. `git diff --check` — **PASS**. Existing Playwright separation prevents operational disposable-backend test running against baseline config.

## Component / responsive / state verification

Browser tests cover real session establishment, permission-aware no-action rendering, unavailable vs empty, success + refresh, responsive mobile. Code review + Next production compile covers shared loading, empty, unavailable, validation, permission, conflict, server error, success components. `@ApiExceptionFilter` retains safe errors. No WCAG conformance claim beyond implemented semantic labels/navigation and responsive checks; no offline test because offline is explicitly deferred. No test snapshot or accepted test record was weakened; no test-only app mock data added.

## Boundaries / genuine blockers

No local implementation blocker. Owner acceptance not claimed. Actual hosted auth/origin/PWA deployment testing and any deferred offline/live-evidence work require separate owner scope. D Sams is not delivered.

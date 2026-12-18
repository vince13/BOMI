# INV-OPS-01 tranche 1.1 — Regression closure (WP01)

**Baseline commit:** `5d48430`  
**Mandate:** Consolidated execution WP01 (core API isolation failures)

## Findings

| Failure | Root cause class | Evidence | Resolution |
|---------|------------------|----------|------------|
| Organisation **400** on `module-access-grants` | **Test fixture** | API returns `module_not_active` when source/target industry modules are not activated at the business | Seed `industry_module_activations` for `food_and_beverage` + `hospitality` in `run-core-api-isolation.mjs` |
| Workforce **503** on `employments` POST | **Schema drift (fixture)** | Server inserts `role_template_id` (`record-employment.ts`); disposable DB stopped at migration `0014` | Extended disposable schema through `0026_employment_role_template.sql` |
| F&B **503** on `effective-permissions` GET | **Schema drift (fixture)** | `effectivePermissionsForSessionActor` UNION includes `commerce_permission_grants` (migration `0030`) | Extended disposable schema with `0030_storefront_commerce_foundation.sql` + RLS/functions |
| Intermittent **503** when both suites in one Jest process | **Test harness** | Shared Nest pool across two large suites | Run each HTTP spec in a **separate Jest process** in `run-core-api-isolation.mjs` |
| IMPL-015 seed without `user_accounts` | **Test fixture** | Relied on core-api seed user ids when suites were combined | Explicit `user_accounts` upsert in `business-control-food-http-database.spec.ts` |

**Not a product regression:** Expected API behaviour (module activation, fail-closed sessions) was correct; disposable schema and seeds lagged application code.

## Schema bundle

Shared file: `scripts/database/core-api-http-disposable-schema.mjs` (imported by `run-core-api-isolation.mjs`).

## Re-verification status

| Command | Result (18 Dec 2026) |
|---------|----------------------|
| `node scripts/database/run-core-api-isolation.mjs` | **BLOCKED** — Docker Postgres `initdb` failed: **No space left on device** |
| `pnpm test:inv-ops-01-pilot-http` | **BLOCKED** — same Docker constraint |

**Owner action:** Free Docker disk (or prune unused volumes/images) then re-run isolation + pilot HTTP to confirm **11/11** locally.

## Gate (WP01 / mandate G1)

**PARTIAL** — Root causes diagnosed and remediated in repo; full green rerun **blocked** on environment disk, not on missing fixes.
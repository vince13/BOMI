# BOMI-IMPL-015 — Business-Control and F&B Operational APIs

Status: **IMPLEMENTED. NOT ACCEPTED.**

Scope: `docs/implementation/BOMI-IMPL-015-SCOPE.md`.

## Administrative status

Registered sequentially as **BOMI-IMPL-015** after accepted BOMI-IMPL-014. Implementation is complete and handed back for independent owner review; **no acceptance is claimed**. No accepted IMPL-001–013 implementation record is changed; accepted IMPL-014 remains unchanged and no R9 finding is reopened or redesigned.

## Files and modules implemented

- `apps/server/src/api/business-control.controller.ts` — 12 authorised POST operations for Finance, Procurement, Inventory, Assets.
- `apps/server/src/api/food-and-beverage.controller.ts` — 9 authorised POST operations for F&B catalogue, service, production, waste, settlement.
- `packages/validation/src/business-control-food.ts` — strict Zod schemas; exported through `packages/validation/src/index.ts`.
- `apps/server/src/modules/organisation/application/require-permission.ts` — reuses exact-node `requirePermission`, adding accepted finance/procurement/inventory/asset/F&B grant tables to its allowlist.
- `apps/server/src/bootstrap/app.module.ts` — registers both controllers.
- Reused `postFinanceJournal`, `recordFinanceInvoice`, `recordGoodsReceipt`, `recordStockMovement`, `recordFoodProduction`, `settleFoodService`, and `bomi.record_fb_waste`; no accepted DB record/function/migration is changed.
- `scripts/database/run-core-api-isolation.mjs` — runs the new real-PG contract test alongside accepted Core API isolation.
- Tests: `apps/server/test/business-control-food-api.spec.ts`; `apps/server/test/business-control-food-http-database.spec.ts`.

## API scope

Business-Control routes (`/api/v1/business-control`): finance ledger-accounts/journals/invoices; procurement suppliers/requisitions/orders/goods-receipts and `orders/:id/receipt`; inventory items/locations/stock-movements; assets.

F&B routes (`/api/v1/food-and-beverage`): products, recipe-lines, menus, menu-products, service-orders, service-lines, production, waste, settlements.

No GET/PATCH/PUT/DELETE routes, payment, procurement invoice-match extension, POS/pricing, service dispatch/return, or PWA is added. No new accepted-record change.

## Security and integrity

Strict schemas reject unknown fields and client actor/tenant/owner/role fields; server-generated UUIDs do not trust request identity. Session tenant/actor derive only from `bomi.current_tenant_id()` / `bomi.current_user_account_id()`. Permission checks are fail-closed and retain accepted exact-node grants; RLS, module activation, same-node references, immutable/append-only records, deferred constraints, and transaction rollback remain database-enforced. No read permission is implicitly implied by write permission: direct inserts avoid `RETURNING` against read-protected rows while returning a server-generated ID.

Database errors remain redacted through `ApiExceptionFilter`; `42501`→403, `23505`→409, `23503`/`23514`/`22P02`→400, with typed operation refusals for unbalanced journal, invalid stock, supply access, and food settlement/access. No raw SQL, connection string, token, or PostgreSQL detail reaches the HTTP response. `authority_limits.enforcement` stays `not_enforced`.

## R9 and residuals

**R9 remains OPEN, not closed or waived.** The accepted IMPL-014 **WP01 security exception** remains visible at `docs/implementation/BOMI-IMPL-014.md` “Owner acceptance” / “Remaining `hospitality_reference(text,uuid)` security exception (R9)”. `bomi.hospitality_reference(text,uuid)` retains `pg_trigger_depth()` plus TEMP revocation; safe removal needs separate hospitality trusted-owner design; `bomi.enforce_hospitality_write()` `CURRENT_USER` + `bomi.hospitality_record` / **RES-8** semantics are preserved; relevant migration `database/migrations/0012_hospitality.sql`, additive `0014_r9_hardening.sql`, `database/policies/014_r9_hardening_rls.sql`. Local PostgreSQL evidence is not hosted Supabase proof. Supabase/Supavisor/PgBouncer verification remains outstanding for managed roles, `TEMP`, `EXECUTE`, `SET LOCAL ROLE bomi_app`, transaction-local `set_config(...,true)`, cleanup, pooler reuse, and adversarial tests.

All eight inherited residuals **RES-1 through RES-8 remain recorded open**; none is closed/waived/reclassified. No hospitality redesign or R9 remediation was attempted.

## Verification

See `docs/implementation/BOMI-IMPL-015-TEST-RESULTS.md` for actual commands and results from this handback. No hosted/cloud/live/shared DB, migration, deployment, PWA, or accepted-record change is claimed.

## Deferred reconciliation

**Completed:** explicitly scoped Business-Control/F&B API slice; no new feature added. **Partially completed:** operational PWA, F&B remaining P11 items, and broader business/industry APIs remain separate; `PLAT-BIZ-API-PWA` is not closed. **Remaining deferred / newly deferred:** none newly deferred. **Changed dependencies:** consumers now have these APIs available but still require separate permissions/module activation and later PWA work. **Changed risks/priorities:** operational PWA next, not authorised here. **R9/residuals:** unchanged. **New owner decisions:** none in this package; D Sams, staging, live R2, authority-limits, PWA, and deployment remain separate gates. **Unrelated deferred capabilities were not reopened.**

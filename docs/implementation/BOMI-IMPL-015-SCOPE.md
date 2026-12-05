# BOMI-IMPL-015 — Business-Control and F&B Operational APIs

Status: **IMPLEMENTATION AUTHORISED; IMPLEMENTED. NOT ACCEPTED.**

Date: 5 December 2026.

## Objective

Expose the already accepted Business-Control and reusable Food & Beverage records through the existing authorised NestJS/OpenAPI boundary, without adding a second ledger, stock book, permission model, database record type, or operational PWA. This supports later D Sams Oven & Table operational work; it does not itself deploy or configure D Sams.

## Planning sources

- `P11` Food & Beverage, `P16` operational interfaces baseline retained but **not PWA scope**, `P18` Core APIs, `P20` Stage 3 Business Control + Stage 4 F&B, `P21-M7` + `P21-M8`.
- Accepted `BOMI-IMPL-014`, `BOMI-IMPL-007`, `BOMI-IMPL-008`, `BOMI-IMPL-009`, and shared `BOMI-IMPL-003` permissions.
- Existing accepted database migrations `0007_finance.sql`, `0008_procurement_inventory_assets.sql`, `0009_food_and_beverage.sql`, and `0014_r9_hardening.sql`; no new migration or accepted-record change.
- `docs/implementation/deferred-scope-register.md`; no deferred capability is included except the explicitly scoped API slice below.

## In scope

### Business-Control `/api/v1/business-control`

- Finance: create ledger account, post balanced journal via `postFinanceJournal`, record invoice via `recordFinanceInvoice`.
- Procurement: create supplier, requisition, order, record goods receipt via `recordGoodsReceipt`.
- Inventory: create stock item, create location, record transfer/issue/adjustment via `recordStockMovement`.
- Assets: register asset on accepted shared asset table with session-owned references.
- Inventory is not a second stock book; finance is not a second ledger; an invoice is not payment; a receipt is not invoice matching; procurement order/receipt and stock effects retain accepted DB invariants.

### Food & Beverage `/api/v1/food-and-beverage`

- Catalogue: product, recipe line, menu, menu-product.
- Operations: service order, service line, production via `recordFoodProduction`, waste via `bomi.record_fb_waste`, service settlement via `settleFoodService`.
- Production/waste reuse accepted shared inventory movements; settlement reuses `bomi.record_posted_journal` through accepted `settle_fb_service`; no pricing/POS/dispatch/return extension, no second F&B ledger or stock store.

### Contract and security boundary

- Every operation is `@Post`, `@HttpCode(201)`, `@ApiTags`, `@ApiBearerAuth`, `@UseGuards(AuthGuard)`, validated with strict `.strict()` Zod, served through `AuthorisedRequestRunner`, registered in `AppModule`, and documented by `@nestjs/swagger`.
- No client actor, owner, tenant, provisioner, role, superuser, or permission input. Tenant is `bomi.current_tenant_id()`; actor is `bomi.current_user_account_id()`; server-generated UUIDs are used for new records where direct inserts are required.
- Existing `requirePermission`, accepted module checks, RLS, same-node references, trigger validation, tenant isolation, append-only/integrity rules, and DB `SECURITY DEFINER` search-path controls remain in force. Permission is not implied across separate operations.
- Existing `ApiExceptionFilter` remains deterministic; no raw DB error detail is returned. `openAuthorisedSession` remains responsible for transaction/rollback/cleanup; no raw DB access is exposed.
- `authority_limits.enforcement` remains `not_enforced`.

## Explicit exclusions

No operational PWA, apps/web work, offline, live R2, `pgmq`, cloud provisioning, deployment/staging, live/shared DB, credentials, Git operations, payment, POS/pricing extension, Hospitality, Construction expansion, reporting/AI runtime, D Sams configuration, or `authority_limits` activation. No unrelated deferred capability is reopened.

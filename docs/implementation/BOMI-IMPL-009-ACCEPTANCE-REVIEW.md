# BOMI-IMPL-009 acceptance review

Date: 30 November 2026. Status: **review only. This review does not accept the package.**

Reviewed the working tree on `main` at HEAD `1555b6666cb272ddd830161b5da85fd61b8c9371`, including the uncommitted IMPL-009 implementation and the uncommitted IMPL-005 through IMPL-008 records that share this tree. The approved scope is `docs/implementation/BOMI-IMPL-009.md`. This review does not accept the package.

## Repository

Branch `main`. HEAD `1555b6666cb272ddd830161b5da85fd61b8c9371`. `origin/main` is three commits behind this HEAD. Nothing was pushed. The worktree is dirty. Nothing was discarded, reset, or stashed. No production system was contacted.

IMPL-009 files:

- `database/migrations/0009_food_and_beverage.sql`
- `database/policies/009_food_and_beverage_rls.sql`
- `apps/server/src/modules/food-and-beverage/application/record-fb-operation.ts`
- `apps/server/src/modules/food-and-beverage/application/record-fb-operation.spec.ts`
- `docs/implementation/BOMI-IMPL-009.md`

The remediation adds cause columns to `inventory_movements` and the requisition quantity check in that same migration. It does not rewrite the accepted IMPL-008 migration file. `docs/implementation/BOMI-IMPL-008.md` records a one-sentence follow-on. The IMPL-008 acceptance text is unchanged. `apps/server/src/bootstrap/app.module.ts` still registers only `HealthController`. There is no food route.

## Stock movement provenance

The original weakness was that a movement row did not say which operational event created it. A batch or waste row could name any existing issue. Presence of a movement was not proof that the movement belonged to that event.

`inventory_movements` now stores `cause_kind`, `cause_id`, and `cause_transaction`. `bomi.assign_movement_cause` writes them on insert and ignores values supplied in the statement. Update and delete of a movement stay refused. A receipt cause is the goods receipt. An ordinary transfer, issue, or adjustment cause is the movement itself. Production and waste set a transaction-local cause immediately before `bomi.record_stock_movement`, using an id chosen before the movement exists. The batch or waste row is inserted in that same transaction.

`bomi.enforce_movement_cause` refuses a food cause whose batch or waste row is missing or does not point back at that movement in the same transaction and at the same node. `bomi.enforce_fb_movement_claim` refuses a batch, consumption, or waste insert that names a movement created for a different event, tenant, node, item, quantity, or transaction. Unique keys stop a second consumption, a second waste row, or a second batch from using the same movement. The shared movement table remains the only stock ledger.

Isolation showed one consumption movement and one yield movement naming the batch that created them, a waste movement naming its waste record, a receipt movement naming its receipt, and the audit payload keeping the consumption cause. It refused attaching that consumption movement to another batch, claiming it as waste, claiming the waste movement from another waste row or as yield, and claiming it from another tenant. A cause without its operational row failed when the deferred constraint was made immediate. A production that would take stock negative left no batch and no movement after rollback.

The request role still has no insert privilege on batches, consumptions, settlements, or waste records. Direct production insert was refused with `42501`.

A database owner who sets `bomi.stock_move`, the cause settings, and `bomi.fb_record` can insert a new movement and its matching waste row in the same transaction. Isolation did that and the constraints matched, then the test rolled the pair back. That owner cannot retarget a movement that already exists. The flags are not permissions. This is the same trusted-owner class as the accepted stock flag and posting flag. It is not an ordinary business operation. Disabling triggers remains a superuser maintenance action.

## Requisition quantity

The original weakness was that an order quantity was not compared with its requisition. The receipt then copied the order quantity, so an order could authorise more stock than the requisition.

The model has one quantity column and no unit column. The order must use the requisition's stock item. A different item is rejected. There is no conversion table. An order without a requisition is rejected. `bomi.enforce_requisition_quantity` locks the requisition for the transaction, sums the orders already recorded, and rejects an order that would exceed the requisition quantity. Partial orders are allowed. Two connections ordering three units against a requisition of four produced one recorded order, and the stored sum was three.

Requisitions and orders remain insert-only. An update of the requisition quantity and a delete of an order were refused, so an amendment or a cancellation cannot rewrite or remove the quantity that was authorised. This package does not add a cancellation document or an approval step. A receipt of an order for two, against a requisition of five, put two units on hand.

## Food and beverage scope

The package still records a product, a recipe line, a menu, a production batch, a service order, a service line, a settlement, a dispatch, a return, and waste. D Sams products, prices, and recipes are not in the migration. Hospitality and Construction are not built. A recipe line does not move stock. The recipe-line quantity is the quantity issued for the batch. It is not multiplied by the yield. A menu has no price. A service order is not a settlement. A return does not restock and does not change the order. Production and waste call `bomi.record_stock_movement`. Settlement calls `bomi.record_posted_journal`, and the debit total must equal the order amount. There is no second stock book and no second ledger.

A hospitality service was refused before the cross-module grant and accepted after `bomi.current_actor_may_cross_module` was granted at that node. The module must be active at the exact node. Food grants use `access.manage_grants` at that node. A self-grant was refused. `authority_limits.enforcement` stayed `not_enforced`. Tenant B saw no products. A member without `food_and_beverage.read` saw none. The server functions send no actor id.

## Verification

Commands, all exit code 0, on 30 November 2026:

- `pnpm db:validate`
- `pnpm test` — 16 suites, 63 tests, 0 skipped
- `pnpm typecheck`
- `pnpm lint`
- `pnpm test:isolation` — PostgreSQL 16.16, session lifecycle passed, 0 skipped

Host port 54329 was refused. The Node harness ran in a container on the database network and rebuilt the disposable database `bomi_isolation` from the reviewed SQL.

## Differences and residuals

1. The IMPL-002 session-actor exception remains open.
2. The IMPL-006 evidence migration-role insert residual remains open.
3. The IMPL-007 database-owner posting-flag residual remains open.
4. The IMPL-008 stock-flag residual remains. Ordinary migration-role SQL still cannot insert a movement. The request role still cannot. The owner who sets the stock flag can insert a movement, and the non-negative stock constraint still applies.
5. The same owner can also set the food-record flag and the movement-cause settings and create a new movement with its batch or waste row in one transaction. The cause must match. An existing movement cannot be claimed again. This is not a request-role path.

An order may be smaller than its requisition. The sum cannot be larger. Child-location and sibling-branch food writes are covered by the exact-scope predicate rather than by separate fixtures.

## Acceptance recommendation

**Ready for owner acceptance**

The reusable Food & Beverage operation matches the approved scope, and the two weaknesses named for this remediation are enforced in the database. Movement provenance is written with the movement and checked against the operational row. Order quantities cannot exceed the requisition, including when two orders are submitted together. The inherited exceptions above stay explicit. This review does not mark the package accepted.

Nothing in this review was committed or pushed. No live infrastructure was provisioned and no production SQL was run. IMPL-010 is not started.

## Owner acceptance

| Record | Value |
| --- | --- |
| Status | ACCEPTED BY PROJECT OWNER |
| Acceptance date | 30 November 2026 |
| Basis | This review, including the movement-provenance and requisition-quantity remediation |
| Repository HEAD | `1555b6666cb272ddd830161b5da85fd61b8c9371` |

The conditions in Differences and residuals remain. Acceptance applies to the reviewed implementation and this working tree. It does not commit this record, push it, or authorise a later package by itself. The owner separately authorised IMPL-010.

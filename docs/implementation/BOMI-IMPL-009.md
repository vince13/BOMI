# BOMI-IMPL-009

Status: **ACCEPTED BY PROJECT OWNER**.

The owner accepted this package on 30 November 2026, on `BOMI-IMPL-009-ACCEPTANCE-REVIEW.md`. Acceptance does not commit, push, or provision anything. The same instruction separately authorised IMPL-010.

Name: Reusable Food & Beverage operation.

## Implementation record

The migration is `database/migrations/0009_food_and_beverage.sql`. Policies are `database/policies/009_food_and_beverage_rls.sql`.

This package records a product, a recipe line, a menu, a production batch, a service order, a service line, a settlement, a dispatch, a return, and waste. D Sams products, prices, departments, and recipes are not in this migration. Hospitality and Construction are not built here. Departmental costing and management reporting stay in IMPL-010.

A product is not a second stock item. It may point at one shared inventory item at the same node. A recipe line names one stock item and a quantity. Inserting a recipe line does not move stock. A menu names products. It does not set a price and does not post a journal.

`bomi.record_fb_production` is the only request-role production path. It requires the module to be active at the product's node and `food_and_beverage.manage_production` at that node. It issues each recipe-line quantity through `bomi.record_stock_movement` and records the yield as one stock adjustment through the same function. The recipe-line quantity is the quantity issued for that batch. It is not multiplied by the yield. The function does not post a journal and does not call `bomi.record_goods_receipt`. A batch with no recipe line is refused before a stock movement is written.

A service order is the kitchen ticket. It stores an amount, a currency, an optional hospitality or construction counterparty, and an optional evidence id. The evidence id is a reference. It is not proof that bytes were stored. Recording the order does not post a journal and does not move stock. When a counterparty is set, the insert calls `bomi.current_actor_may_cross_module('food_and_beverage', counterparty, 'write', scope)` on this table. A null counterparty stays inside Food & Beverage. Inventory and finance stay on their own permissions. They are not `module_access_grants` targets.

`bomi.settle_fb_service` is the only request-role settlement path. It requires `food_and_beverage.record_service` and, when the order names a counterparty, the same cross-module write grant. It posts one journal through `bomi.record_posted_journal`. The journal debit total must equal the order amount and the currency must be the order currency. A mismatch rolls the journal back. One order has one settlement. The settlement does not change the order and does not move stock.

A dispatch is one record for one order. A return is one record for one order. Neither changes the order, posts a journal, or moves stock. A return does not restock and does not post a reversing journal.

`bomi.record_fb_waste` issues stock through `bomi.record_stock_movement` and requires `food_and_beverage.record_waste`. It does not post a journal.

Each stock movement stores `cause_kind`, `cause_id`, and `cause_transaction`. `bomi.assign_movement_cause` writes those values and ignores a cause supplied in the insert. A receipt names its goods receipt. An ordinary transfer, issue, or adjustment names itself. A production issue names its batch as `fb_production_consumption`. The yield adjustment names that same batch as `fb_production_yield`. A waste issue names its waste record as `fb_waste`. The batch or waste id is chosen before the movement is written, and the operational row is inserted in the same transaction. A deferred constraint refuses a food cause that does not match that row. A later insert cannot retarget a movement: update of a movement is refused, and the claim trigger rejects a batch, consumption, or waste row whose movement was created for a different event, tenant, node, or transaction. One movement has one cause. Production still calls `bomi.record_stock_movement`. It does not keep a second stock book.

An order requires a requisition. There is no order without one. The requisition and the order are quantities of the same stock item. There is no separate unit column and no conversion. `bomi.enforce_requisition_quantity` locks the requisition, then refuses an order that would make the sum of order quantities larger than the requisition quantity. Partial orders are allowed. Two concurrent orders take that lock, so the second sees the first. A requisition and an order cannot be updated or deleted, so an amendment or a cancellation cannot rewrite the quantity that was authorised. The receipt function still copies the order quantity. It cannot receive more than that order.

Deferred constraints require a production batch to have its consumption issue and its yield adjustment, a waste row to name that issue, and a settlement to name a journal from the same transaction whose debits equal the settlement amount. The request role has no insert privilege on batches, consumptions, settlements, or waste records. Catalogue, service, dispatch, and return rows are insert-only. Update and delete are refused for every role.

Permissions are `food_and_beverage.read`, `food_and_beverage.manage_catalogue`, the existing `food_and_beverage.manage_production`, `food_and_beverage.record_service`, `food_and_beverage.record_dispatch`, `food_and_beverage.record_return`, and `food_and_beverage.record_waste`. One permission does not imply another. Parent rows used by a write are read through trigger-depth-guarded functions, so a write does not require `food_and_beverage.read`. Grants are rows in `fb_permission_grants`. Who may write them remains `access.manage_grants` at that same node. The actor cannot grant themselves.

`authority_limits.enforcement` remains `not_enforced`. A workflow decision is not required. Approval stays in IMPL-005.

The server functions `recordFoodProduction` and `settleFoodService` send no actor id. There is no HTTP route.

## Verification

The remediation run on 30 November 2026 passed, each with exit code 0:

- `pnpm db:validate`
- `pnpm test` — 16 suites, 63 tests
- `pnpm typecheck`
- `pnpm lint`
- `pnpm test:isolation` — PostgreSQL 16.16, including session lifecycle

No test was skipped. Host port 54329 was refused, so the Node harness ran in a container on the database network.

The isolation run kept the earlier food cases: catalogue grant, self-grant refusal, a recipe that does not move stock, production without a journal, a hospitality service that requires the cross-module grant, one shared settlement journal that does not move stock or change the order, rollback of a mismatched journal, dispatch, return, and waste without a second ledger or a second stock book, Tenant B seeing no products, and a member without `food_and_beverage.read` seeing none.

It also refused an order above the requisition, allowed partial orders whose sum stayed at the requisition quantity, refused a different stock item, refused an order without a requisition, refused an update of the requisition quantity and a delete of an order, received two units from an order of two against a requisition of five, and let one of two concurrent orders of three against a requisition of four succeed. A consumption movement and a yield movement named their batch. A waste movement named its waste record. Audit payload kept that cause. An existing movement could not be attached to another batch, claimed as the other event, or reused. A movement cause without its operational row failed the deferred constraint. A production that would take stock negative left no batch and no movement.

## Boundaries that remain

The IMPL-002 session-actor exception remains. The IMPL-006 evidence migration-role insert residual remains. The IMPL-007 database-owner posting-flag residual remains. The IMPL-008 stock-flag residual remains. This package does not close them. An order may still be smaller than its requisition. The sum of orders cannot be larger.

A database owner can set `bomi.stock_move`, `bomi.movement_cause_kind`, `bomi.movement_cause_id`, and `bomi.fb_record` and insert a new movement together with its batch or waste row in that same transaction. Those flags are not food or inventory permissions. The request role has no insert privilege on the function-only tables, and the cause trigger ignores a cause supplied on the insert. The owner cannot retarget a movement that already exists, and a food cause without its matching row cannot commit. The pair the owner creates is a real movement and a real event, not a second claim on an old movement. The owner still bypasses `inventory.move`, `inventory.adjust`, and the food permission, which is the existing stock-flag and food-flag boundary. Disabling triggers is a superuser maintenance action. It is not an application path.

No live route, bucket, or production database was created.

## Closure

The owner accepted this package on 30 November 2026. The review that preceded acceptance stays in `BOMI-IMPL-009-ACCEPTANCE-REVIEW.md`.

Conditions carried forward:

1. The IMPL-002 session-actor exception remains open.
2. The IMPL-006 evidence migration-role insert residual remains open.
3. The IMPL-007 database-owner posting-flag residual remains open.
4. The IMPL-008 stock-flag residual remains open. An order may still be smaller than its requisition. The sum of orders cannot be larger.
5. A database owner can set the stock flag, the movement-cause settings, and the food-record flag and insert a new movement with its matching batch or waste row in the same transaction. The cause must match. An existing movement cannot be claimed again. Those flags are not permissions.

Acceptance does not commit this record. IMPL-010 is a separate package.

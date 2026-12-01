# BOMI-IMPL-008

Status: **ACCEPTED BY PROJECT OWNER**.

The owner authorised closure of this package on 30 November 2026, on `BOMI-IMPL-008-ACCEPTANCE-REVIEW.md`. Closure does not commit, push, or provision anything. The same instruction separately authorised IMPL-009.

Name: Procurement, inventory, and the shared asset register.

## Implementation record

The migration is `database/migrations/0008_procurement_inventory_assets.sql`. Policies are `database/policies/008_procurement_inventory_assets_rls.sql`.

This package is the shared procurement, stock, and asset register. It does not create a second ledger, a Food & Beverage operation, accommodation maintenance, or construction plant deployment. A later module records how it uses an asset. It does not invent another register.

Catalogue permissions, each at one exact node: `procurement.read`, `procurement.manage_suppliers`, `procurement.request`, `procurement.order`, `procurement.receive`, `procurement.match_invoice`, `inventory.read`, `inventory.manage`, `inventory.move`, `inventory.adjust`, `inventory.count`, `asset.read`, and `asset.register`. One permission does not imply another. A node does not cover another node. Who may grant them is `access.manage_grants` at that same node. The session actor cannot grant themselves. A tenant-root grant does not write one of these grants at a node.

A supplier, a requisition, an order, a goods receipt, and an invoice match are separate records. A requisition does not create an order. An order does not receive goods and does not change stock. One order belongs to one requisition. `bomi.record_goods_receipt` is the only request-role path that receives an order. It requires `procurement.receive` at the order's node, writes one receipt, and writes one receipt movement for the ordered quantity into a stock location at that same node. A second receipt of the same order is refused. The request role cannot insert or update `procurement_receipts` or `inventory_movements` directly.

A receipt does not create an invoice, a payment, or a journal. An invoice match links one receipt to one existing invoice at the same node. It does not change the invoice amount, create a payment, or post a journal.

Stock on hand is the sum of movements. `bomi.enforce_stock_on_hand` is a deferred constraint. A movement that would take stock below zero cannot commit, including a movement written by the migration role. A transfer has a source and a destination. An issue has a source and a reason. An adjustment has a reason and one location. A receipt movement belongs to its goods receipt. `bomi.enforce_receipt_posts_stock` refuses a receipt that does not record that matching movement. A count stores the counted quantity and the on-hand quantity at that moment. It does not insert a movement. Ordinary SQL from the migration role cannot insert a supplier or a movement. The request role has no insert privilege on the movement table, so the internal stock flag does not give it a write path.

An asset has an owner, an organisational location, an optional cost journal at that same node, and an optional evidence id. The evidence id is a reference. It is not proof that bytes were stored. Registering an asset does not move stock and does not post a journal. An asset is not a stock item.

`authority_limits.enforcement` remains `not_enforced`. A workflow decision is not required before a requisition, an order, a receipt, a movement, a count, a match, or an asset. Approval stays in IMPL-005. This package does not invent that gate.

The server functions `recordGoodsReceipt` and `recordStockMovement` send no actor id. There is no HTTP route.

## Verification

The local run on 30 November 2026 passed Prisma validation, `pnpm test` with 15 suites and 61 tests, typecheck, lint, and `pnpm test:isolation` on PostgreSQL 16.16, including session lifecycle. No test was skipped. Exit code 0. Host port 54329 was refused, so the Node harness ran in a container on the database network.

The isolation run refused a supplier without `procurement.manage_suppliers`, refused a self-granted receive permission, refused an order at another business, received four units without creating a journal or a payment, refused a second receipt of that order, kept a count of 1 from changing the on-hand quantity of 4, refused an issue that would take stock negative, matched the receipt to the existing invoice without changing its amount of 80, registered an asset against the posted journal without moving stock or posting another journal, refused a change to the order and a delete of a movement, refused a direct movement by the request role, refused a direct supplier insert and a direct movement by the migration role, and refused a negative movement by the migration role with the stock flag set. Tenant B saw no orders, assets, or movements. A member without `inventory.read` or `asset.read` saw neither. Authority limits stayed `not_enforced`.

## Boundaries that remain

The IMPL-002 session-actor exception remains. The IMPL-006 evidence migration-role insert residual remains. The IMPL-007 database-owner posting-flag residual remains. This package does not close them.

A database owner can set the internal stock flag and insert a movement in that same transaction. The flag is not an inventory permission. The request role cannot use it. The stock constraint still rejects a negative balance, and a receipt still has to match its order. Disabling triggers is a superuser maintenance action. It is not an application stock path.

No live route, bucket, or production database was created.

## Closure

The owner authorised closure of this package on 30 November 2026. The review that preceded closure stays in `BOMI-IMPL-008-ACCEPTANCE-REVIEW.md`.

Conditions carried forward:

1. The IMPL-002 session-actor exception remains open.
2. The IMPL-006 evidence migration-role insert residual remains open.
3. The IMPL-007 database-owner posting-flag residual remains open.
4. A deliberate database-owner operation can set the internal stock flag and insert a movement in the same transaction. That is not an inventory permission. Ordinary migration-role SQL cannot. The request role cannot. Stock still cannot commit below zero, and a receipt still has to match its order.
5. An order quantity is not required to equal the requisition quantity. The receipt quantity is the order quantity.

Closure does not commit this record. IMPL-009 is a separate package.

IMPL-009 remediation caps the sum of order quantities at the requisition quantity for the same stock item, and records the cause of each stock movement on that movement. An order may still be smaller than its requisition. The stock-flag residual remains. This follow-on does not change the IMPL-008 acceptance.

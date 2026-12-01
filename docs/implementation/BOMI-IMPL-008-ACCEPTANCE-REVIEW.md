# BOMI-IMPL-008 acceptance review

Date: 30 November 2026. Status: **review only. The owner authorised closure afterwards. This review text is unchanged.**

Reviewed the working tree on `main` at HEAD `1555b6666cb272ddd830161b5da85fd61b8c9371`, including the uncommitted IMPL-008 implementation and the uncommitted IMPL-005 and IMPL-007 records that share this tree. The approved scope is `docs/implementation/BOMI-IMPL-008.md`. This review does not accept the package. No implementation file was changed for this review.

## Repository

Branch `main`. HEAD `1555b6666cb272ddd830161b5da85fd61b8c9371` ("Record that IMPL-006 and IMPL-004 are implemented and not accepted."). `origin/main` is `0ccbf695475f446ef5302f502b4a086612ede802`. Local `main` is 3 commits ahead. Nothing was pushed. The worktree is dirty. Nothing was discarded, reset, or stashed. No production system was contacted.

IMPL-008 files:

- `database/migrations/0008_procurement_inventory_assets.sql`
- `database/policies/008_procurement_inventory_assets_rls.sql`
- `apps/server/src/modules/procurement/application/record-supply.ts`
- `apps/server/src/modules/procurement/application/record-supply.spec.ts`
- `docs/implementation/BOMI-IMPL-008.md`

IMPL-008 also adds `procurement_permission_grants`, `inventory_permission_grants`, and `asset_permission_grants` to the existing grant-administration branch in `database/migrations/0006_grant_administration.sql`, and adds the supply cases to `scripts/database/tenant-isolation.mjs` and `database/prisma/schema.prisma`. That grant follow-on uses the same `access.manage_grants` rule. It does not change the accepted IMPL-005 decision.

The same dirty tree still holds the uncommitted IMPL-005 workflow and the accepted IMPL-007 ledger. Those acceptance records were not rewritten by this review. `apps/server/src/bootstrap/app.module.ts` still registers only `HealthController`. There is no procurement, inventory, asset, finance, or workflow route, and no `0009` migration.

## Procurement controls

Requisitions, orders, receipts, and invoice matches are separate tables. Each insert requires its own exact-node permission: `procurement.request`, `procurement.order`, `procurement.receive`, and `procurement.match_invoice`. A requisition insert does not insert an order. The isolation run saw zero orders after the requisition. An order insert does not insert a receipt or a movement. `bomi.record_goods_receipt` is the only request-role receive path. `bomi_app` has `SELECT` on `procurement_receipts` and no `INSERT`, `UPDATE`, or `DELETE`. The function checks an active membership and `procurement.receive` at the order's own node, then checks that the stock location is at that same node. It copies the order's item and quantity. The caller cannot pass a different quantity.

A second receipt of the same order hits `UNIQUE (tenant_id, order_id)`. Isolation returned `23505`. `bomi.enforce_receipt_posts_stock` is deferred and requires exactly one receipt movement whose item, quantity, and destination match that order and receipt. A receipt therefore cannot commit for more or less than the order quantity. The isolation receipt of four units left stock on hand at four, and the journal count and the payment count were unchanged.

An order must name a requisition, a supplier, and an item at the same node. The order trigger does not compare `procurement_orders.quantity` with `procurement_requisitions.quantity`. An actor who holds `procurement.order` at that node can record an order quantity larger than the requisition, and the receipt will then take that order quantity. The package record treats the order quantity as the quantity received. It does not make the requisition a ceiling. Severity: low. This is a boundary of the approved package, and it is not a separate isolation case.

The invoice match is a foreign key from one receipt to one existing `finance_invoices` row at the same node. Isolation matched the receipt to the invoice of 80 and the invoice amount, the journal count, and the payment count stayed as they were. The match does not compare quantity or amount. That is the link described in the package record. It does not post a journal, create a payment, or change the invoice. The other finance coupling is the optional `assets.cost_journal_id` foreign key. Registering an asset does not insert a journal.

An order whose scope was another business was refused with `42501`. Tenant B's session saw no orders. `record_goods_receipt` looks up the order with `bomi.current_tenant_id()`, so another tenant's order is not visible to the function. A child location and a sibling branch are not separate procurement fixtures. The insert policies and `current_actor_holds_supply_permission` match one scope. Severity: none. This is the same coverage note as the finance review.

## Inventory controls

The receipt function inserts one `receipt` movement for the ordered quantity. On-hand is the sum of movements, not a second balance that can drift. After the receipt, on hand at the destination was 4. A later transfer of 1 was a separate `inventory.move` call. An issue of 9 from the remaining quantity failed when `inventory_movements_cannot_go_negative` was set immediate, with `stock on hand cannot be negative`.

A count insert stores the caller's counted quantity and the trigger `bomi.record_count_snapshot` overwrites `on_hand_quantity` from the movement sum. Isolation inserted a count of 1 with a supplied on-hand of 99. The row kept counted quantity 1 and on-hand 4, and the movement count did not change. An adjustment is a separate movement kind. It requires `inventory.adjust`, a non-empty reason, and exactly one location. The table check enforces that shape. The movement insert is audited by `bomi.record_organisation_change`, which appends the session actor, the table name, the row id, and the row payload. The order's audit actor in isolation was the session actor. Movement history is insert-only: `UPDATE` and `DELETE` raise `a supply record cannot be changed` or `a supply record cannot be removed` before the stock flag is considered, for every role.

Direct insert by `bomi_app` into `inventory_movements` returned `42501`. Direct insert by the migration role, without the flag, returned `42501`. The same role, after setting the flag, could insert the row and was then refused by the non-negative constraint with `23514`.

Request-role stock writes go through `bomi.record_stock_movement` or the receipt function. A transfer or an issue requires `inventory.move` at the named node. An adjustment requires `inventory.adjust` at that node. The function rejects `receipt` with `a receipt is recorded with the goods received note`. Item and location scope are checked against that node before the flag is set.

## Internal stock flag

`bomi.stock_move` and `bomi.goods_receipt` are transaction-local custom settings. `set_config(..., true)` does not survive commit, and it is cleared by the functions after a successful write.

Any session can set the custom setting, including `bomi_app`. Setting it does not grant table privileges. `bomi_app` has no `INSERT` on `inventory_movements` or `procurement_receipts`, so the privilege check fails before `bomi.enforce_supply_write` runs. Isolation showed that direct movement insert by the request role. The request role cannot use the flag as a write path.

Ordinary migration-role SQL also cannot. The tables are owned by that role, so grants do not stop it, and a superuser bypasses row-level security. The trigger still runs. Without the flag it raises `stock is moved through the stock function` or `goods are received through the receipt function`. Isolation showed the movement and supplier refusals.

The migration role can set `bomi.stock_move` to `open` and insert a movement in that same transaction. On that path the trigger returns the row without checking `inventory.move` or `inventory.adjust`, and without repeating the function's item and location scope checks. The table `CHECK` still requires a valid kind, a positive quantity, and the source and destination shape. `bomi.enforce_stock_on_hand` still rejects a negative result. A receipt still has to match its order through `bomi.enforce_receipt_posts_stock`, which does not consult the flag. `UPDATE` and `DELETE` are still refused. The audit trigger still appends the insert. The actor on that audit row is `bomi.current_user_account_id()`, which is the inherited IMPL-002 session value. `audit_events.actor_user_account_id` allows null, so an owner session with an empty actor setting would record a null actor. That is the existing session-actor exception, not a new audit bypass.

This is a trusted-owner boundary of the same class as the accepted IMPL-007 posting flag. It is not an application permission and it is not available to an ordinary request. It does bypass the inventory permission check for the table owner who deliberately sets the flag. It does not bypass the non-negative constraint, the receipt-to-order equality constraint, or the audit insert. A superuser who disables triggers can bypass this constraint and the audit trigger together. That remains a maintenance action, not an application stock path.

Severity: low. The boundary is real and must stay explicit. It is not a request-role privilege escalation.

## Asset register

`assets` stores `asset_owner_user_account_id`, the organisational node in `scope_type` and `scope_id`, an optional `cost_journal_id`, and an optional `evidence_object_id`. The asset owner must be an active member of the tenant. A cost journal, when present, must be a `finance_journals` row at the same node. The evidence id has no foreign key. It is a reference, as on a journal, and it is not proof that bytes were stored. Isolation registered an asset against the posted journal. The movement count and the journal count did not change.

Insert requires `asset.register` at that node. `UPDATE` and `DELETE` are refused for every role. The insert is audited. There is no correction path in this package. Tenant B saw no assets. A member without `asset.read` saw none. A child location and a sibling branch are covered by the exact-scope predicate and are not separate asset fixtures.

## Security and architecture

The session actor still comes from the transaction-local setting. The IMPL-002 exception remains open. This package does not close it.

Grant writes for the three new grant tables use `bomi.grant_write_allowed` with root appointment disabled, and `bomi.enforce_grant_administration` includes those tables in the same branch as finance grants. Isolation refused a self-grant of `procurement.receive`. A tenant-root grant does not write a supply grant at a node. Exact-node behaviour for child, sibling, and tenant root remains the accepted grant-administration cases. Those cases were not rebuilt as procurement fixtures.

Existing `permission_conflicts` are unchanged. `procurement.receive` is not paired with `finance.record_payment`. The package record leaves approval in IMPL-005 and does not add a workflow gate before a requisition, an order, a receipt, a movement, a count, a match, or an asset. `authority_limits.enforcement` stayed `not_enforced` after the supply cases.

The IMPL-006 evidence migration-role insert residual remains. The IMPL-007 rule that a posted journal must balance, including for the migration role, was exercised again in this isolation run before the supply cases. Finance tables are not written by a receipt, a match, or an asset registration.

`bomi_app` remains `NOLOGIN`, `NOSUPERUSER`, and `NOBYPASSRLS`. Supply tables have forced row-level security. `PUBLIC` has no table grants. `bomi.supply_reference_scope` and the stock and receipt constraint functions are security definer, owned by the migration role, and a direct call is rejected when trigger depth is below 1. Isolation refused a direct item-scope read.

No live route, bucket, queue, or production database was created.

## Verification

Commands were run from `/Users/newgen/Desktop/BOMI` on 30 November 2026, with `.toolchain/bin` on `PATH`.

| Command | Result | Exit |
| --- | --- | --- |
| `pnpm db:validate` | Prisma schema valid | 0 |
| `pnpm test` | 15 suites, 61 tests, 61 passed | 0 |
| `pnpm typecheck` | Workspace typecheck passed, including a second Prisma validation | 0 |
| `pnpm lint` | ESLint finished with no findings | 0 |
| `pnpm test:isolation` | PostgreSQL 16.16, session lifecycle passed, `tenant isolation: passed` | 0 |

No test was skipped. The Jest runner reported 61 passed of 61 total.

Host port 54329 was refused. The isolation script ran the Node harness in a container on the database network and rebuilt the disposable database `bomi_isolation` from the reviewed SQL. That environmental qualification is not a failed test. The counts and the PostgreSQL version match `BOMI-IMPL-008.md`.

## Differences and residuals

1. The database owner can set `bomi.stock_move` and insert a movement in that transaction without `inventory.move` or `inventory.adjust`. Ordinary migration-role SQL cannot. The request role cannot. Negative stock still cannot commit, and a receipt still has to match its order. The audit insert still runs. Severity: low. This is the trusted-owner boundary assessed above. It is the same class as the accepted IMPL-007 posting-flag residual.
2. An order quantity is not required to equal the requisition quantity. The receipt quantity is the order quantity, and it cannot differ from that order. Severity: low. The package record describes that receipt rule and does not add a requisition ceiling.
3. An invoice match does not compare the receipt quantity with the invoice amount. Severity: none. The package record defines the match as a link that leaves the invoice unchanged.
4. Child-location and sibling-branch supply writes are not separate isolation cases. The exact-scope predicate covers them. Severity: none.
5. The IMPL-002 session-actor exception, the IMPL-006 evidence migration-role insert residual, and the IMPL-007 database-owner posting-flag residual remain. This package does not close them.

No request-role path was found that receives goods twice, receives a quantity other than the order quantity, posts a journal from a receipt or an asset, changes stock from a count, or takes stock below zero.

## Outstanding owner decisions

None inside the approved IMPL-008 scope. The inherited IMPL-002, IMPL-006, and IMPL-007 residuals stay open. The stock-flag boundary in this review is explicit and is not a new workflow or a new ledger.

## Acceptance recommendation

IMPL-008 is ready for the owner's acceptance decision.

The procurement chain, the stock movements, the count, and the asset register match `BOMI-IMPL-008.md`. A receipt is not an invoice, a payment, or a journal. A count is not an adjustment. An asset is not a stock item. Exact-node supply permissions go through `access.manage_grants`. Stock on hand cannot commit below zero on the request path or on the flagged migration-role path. Authority limits stay `not_enforced`. The full suite passed on this tree. This review does not mark the package accepted.

Nothing in this review was committed or pushed. No live infrastructure was provisioned and no production SQL was run.

## Owner closure

| Record | Value |
| --- | --- |
| Status | ACCEPTED BY PROJECT OWNER |
| Closure date | 30 November 2026 |
| Basis | This review, including the internal stock-flag boundary |
| Repository HEAD | `1555b6666cb272ddd830161b5da85fd61b8c9371` |

Conditions carried forward:

1. The IMPL-002 session-actor exception remains open.
2. The IMPL-006 evidence migration-role insert residual remains open.
3. The IMPL-007 database-owner posting-flag residual remains open.
4. A deliberate database-owner operation can set the internal stock flag and insert a movement in the same transaction. This is not an inventory permission. The non-negative constraint and the receipt-to-order check still apply.
5. An order quantity is not required to equal the requisition quantity. The receipt quantity is the order quantity.

Closure applies to the reviewed implementation and this working tree. It does not commit this record, push it, or authorise a later package by itself. The owner separately authorised IMPL-009.

# INV-OPS-01 — Partial goods receipt proposal (NOT APPLIED)

**Current behavior (IMPL-008):** One `procurement_receipts` row per `procurement_orders.id` (`UNIQUE (tenant_id, order_id)`). Receipt posts **full order quantity**.

**Pilot scenario C impact:** **Cannot** demonstrate partial-then-complete receipt without schema change.

## Proposed direction (future)

- Allow multiple receipts per order with `received_quantity` cumulative ≤ order quantity.
- Adjust `record_goods_receipt` to accept quantity parameter or line-level receives.
- Update `enforce_receipt_posts_stock` accordingly.

**Status:** Documented only. G2 partial-receipt acceptance remains **BLOCKED** until applied.
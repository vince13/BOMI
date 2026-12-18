# INV-OPS-01 — Operator guidance (inventory & procurement)

**Audience:** Business operators with grants on a branch or business node.

## Daily stock position

1. Open **Inventory** → review **Stock levels** (item × location on-hand).
2. Use **Operational snapshot** for open purchase orders and count variances.

## Opening stock (pilot)

1. Add **stock item** and **location** if needed.
2. Use **Record opening stock** — enter quantity, location, and provenance in the reason field.
3. Confirm the dialog — movement is permanent.

## Receive a purchase

1. **Procurement** → add supplier → requisition → purchase order.
2. **Record goods receipt** against the order and location — stock increases for the **full order quantity**.
3. Do not receive the same order twice; the system rejects duplicates.

## Count and fix variance

1. **Record stock count** with counted quantity.
2. If **Count variances** shows a difference, post an **Adjust stock** with a clear reason.

## Wastage

Use **Move or issue stock** with kind **issue** and a wastage reason.

## Permissions

Exact-node grants apply. If an action is missing, ask an administrator for `inventory.*` or `procurement.*` at your business or branch.
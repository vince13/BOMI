# INV-OPS-01 — Reorder threshold migration proposal (NOT APPLIED)

**Owner decision:** Tranche-one hosted DDL **not authorized**. This document is **proposal only**.

## Gap

`inventory_items` has no `reorder_threshold` or `reorder_quantity`. OPERATIONAL summary sets `reorderThresholdSupported: false`.

## Proposed shape (future)

```sql
-- PROPOSAL ONLY — do not apply without hosted gate
ALTER TABLE inventory_items
  ADD COLUMN reorder_threshold numeric CHECK (reorder_threshold IS NULL OR reorder_threshold >= 0),
  ADD COLUMN reorder_quantity numeric CHECK (reorder_quantity IS NULL OR reorder_quantity > 0);
```

- Permission: `inventory.manage` to set thresholds.
- Read: include in `operational-summary` low-stock rows where `on_hand < reorder_threshold`.
- **Not** an automated notification (SC-NOT H6 not authorized).

## Prerequisites to apply

1. Hosted backup per migration register practice.  
2. Disposable migration test.  
3. Owner authorization for hosted DDL.
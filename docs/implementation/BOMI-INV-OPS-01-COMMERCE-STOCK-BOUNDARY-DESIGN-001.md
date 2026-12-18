# INV-OPS-01 WP06 — Commerce vs Universal Core stock boundary (design only)

**Status:** Design — **no implementation authorized**

## Current state

```mermaid
flowchart LR
  subgraph core [IMPL-008 Universal Core]
    IM[inventory_movements]
    II[inventory_items]
  end
  subgraph commerce [Workstream G]
    CV[storefront_product_variants.availability_status]
    CC[commerce_variant_committed_quantity]
    CO[SC-ORD order lines / locks]
  end
  PR[Procurement receipt] --> IM
  CO --> CC
```

| Source | What it represents |
|--------|-------------------|
| **IMPL-008** `inventory_movements` | Authoritative on-hand at `inventory_locations` (sum of movements) |
| **Commerce variant** `availability_status` | Merchandising flag (`in_stock`, `out_of_stock`, …) — operator/catalogue controlled |
| **SC-ORD** | `commerce_variant_committed_quantity` + concurrency on order placement — **not** IMPL-008 ledger |

**No automatic sync** between commerce availability and IMPL-008 quantities today.

## Risks

- Operator may show “in stock” on storefront while IMPL-008 quantity is zero (or reverse).
- F&B production/waste uses IMPL-008; storefront orders use commerce path — dual truth until bridge exists.

## Target architecture (phased)

1. **Single ledger:** IMPL-008 remains authoritative for physical stock.
2. **Commerce projection:** Availability derived from ledger + reservations (read model), not a separate mutable flag.
3. **Reservations:** On order submit, reserve quantity; on cancel/timeout, release; on fulfilment, issue movement.
4. **Idempotency:** Reuse SC-ORD idempotency keys for movement side-effects.
5. **Reconciliation:** Admin report comparing projection vs ledger; no silent merge.

## Acceptance criteria (future programme)

- Disposable: order cannot commit below ledger on-hand when policy requires linkage.
- Tenant isolation on reservation rows.
- No payment-provider dependency.

**Deferred:** All DDL and HTTP changes for bridge — separate owner gate after INV-OPS-01 pilot.
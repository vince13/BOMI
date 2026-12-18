# INV-OPS-01 WP01 — Capability matrix

**Audit date:** 18 December 2026  
**Sources:** IMPL-008 acceptance, IMPL-015/016, operational-read routes, business-control controller, PWA `/inventory`, `/procurement`.

| Capability | Status | Evidence |
|------------|--------|----------|
| Stock items & locations | **Accepted / implemented** | `inventory_items`, `inventory_locations`; manage APIs |
| On-hand from movements | **Implemented** | `GET operational/inventory/stock-levels` |
| Goods receipt → stock | **Implemented** | `bomi.record_goods_receipt`; UNIQUE one receipt/order |
| Transfer / issue / adjustment | **Implemented** | `record_stock_movement`; PWA forms |
| Stock count + variance snapshot | **Implemented** | `inventory_counts`; trigger sets `on_hand_quantity` |
| Variance resolution | **Partial** | Manual adjustment; no auto-post from count |
| Opening stock | **Partial → improved** | Adjustment with guided “Opening stock” form |
| Wastage | **Implemented** | `issue` kind + reason |
| Suppliers / requisition / PO | **Implemented** | Procurement tables + POST APIs |
| Partial receipt | **Absent** | One receipt per order, full order qty |
| Reorder / low-stock threshold | **Absent** | No column on `inventory_items` |
| Invoice match | **Implemented** | Link only; no AP settlement |
| Commerce catalogue stock | **Separate** | `availability_status` / SC-ORD races — see WP06 design |
| Operational reporting (INV-OPS) | **Implemented tranche 1** | Summary, variances, PO status endpoints |
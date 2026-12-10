# Milestone 3 — Stock count SOP (governance-aligned)

**Step:** 3.03  
**Status:** Procedure documented — **execution deferred** to owner (M3-O-03)

BOMI offers stock-count submission via PWA at **Inventory → Record stock count** (`inventory.count`; count does **not** auto-adjust stock). Per Gate A / D Sams governance:

1. Owner performs **physical count** on agreed date (Gate B workbook).
2. **Independent checker** reviews count sheet (no self-review).
3. Adjustments use **`inventory.adjust`** in BOMI only after review — separate actor where possible.
4. Reconcile to Gate B opening quantities before declaring opening balances live.
5. Record evidence reference (metadata) or external custody per Gate B Evidence sheet.

**No default quantities or SKUs** — all values from validated Gate B only.

**Owner sign-off:** ☐ Count completed ☐ Checker ☐ Finance ☐ Date ___
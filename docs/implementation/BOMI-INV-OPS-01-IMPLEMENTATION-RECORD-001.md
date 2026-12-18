# INV-OPS-01 — Implementation record 001

**Programme:** INV-OPS-01 — Inventory & Procurement Pilot Operational Depth  
**Parent evidence:** `6887550e150ff535abb875ac391debe66950657c`  
**Status:** **Local implementation tranche 1 complete** (disposable tests when DB env present)  
**Hosted DDL:** **Not authorized / not performed**  
**SC-PAY:** **Controlled deferral** unchanged

---

## G0 — Baseline and scope integrity — **PASS**

Verified reuse of IMPL-008 (migrations `0008`), IMPL-015 business-control POST APIs, IMPL-016 PWA pages. No second ledger. Partial receipts **not** in schema (`UNIQUE (tenant_id, order_id)` on receipts). Reorder thresholds **absent** on `inventory_items`.

Capability matrix: `docs/implementation/BOMI-INV-OPS-01-WP01-CAPABILITY-MATRIX-001.md`.

---

## Work packages (summary)

| WP | Outcome |
|----|---------|
| **WP01** | Capability matrix + backlog |
| **WP02** | Opening-stock UX, transfers, adjustments, counts, variance reads; confirm on stock mutations |
| **WP03** | Purchase-order status view; receive confirm; pipeline copy |
| **WP04** | Inventory/procurement PWA polish (metrics, columns, callouts) |
| **WP05** | Operational summary + count variances + threshold **proposal** (no DDL) |
| **WP06** | Commerce stock-boundary design doc |
| **WP07** | Pilot HTTP spec + regression note |

---

## Code changes (tranche 1)

| Area | Change |
|------|--------|
| Server | `operational-insights.ts`; GET `inventory/operational-summary`, `inventory/count-variances`, `procurement/purchase-order-status` |
| Web | `OperationalMetricGrid`; inventory/procurement pages; `ApiForm.confirmBeforeSubmit` |
| Tests | `apps/server/test/inv-ops-01-pilot-http-database.spec.ts` |

---

## Gate matrix (tranche 1)

| Gate | Verdict | Notes |
|------|---------|-------|
| G0 | **PASS** | |
| G1 | **PASS** | Opening/adjust/transfer/count/issue via existing APIs |
| G2 | **PARTIAL** | Full receive + duplicate block **PASS**; **partial receive BLOCKED** (schema) |
| G3 | **PASS** | UX improvements; confirm dialogs |
| G4 | **PASS** | Summary/variances; threshold proposal only |
| G5 | **PASS** | Design only |
| G6 | **PASS** | No SC-PAY changes; pilot spec added |
| G7 | **PASS** | This record + WP evidence |

---

## Pilot readiness

**Local/disposable:** **Ready** for scenarios A, B, D, E, F, G (C partial — documented).  
**Hosted:** **Not performed**.  
**Business pilot acceptance:** **Not claimed**.

---

## Residuals (preserved)

- SC-ORD COD ×3 — out of scope  
- R9 / `authority_limits` — open  
- IMPL acceptance residuals — open  
- Partial procurement receipts — requires future migration (proposal 001)
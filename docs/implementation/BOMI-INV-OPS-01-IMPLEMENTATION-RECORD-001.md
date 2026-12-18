# INV-OPS-01 — Implementation record 001

**Programme:** INV-OPS-01 — Inventory & Procurement Pilot Operational Depth  
**Parent evidence:** `6887550e150ff535abb875ac391debe66950657c`  
**Status:** **Tranche 1 implemented; verification remediation applied** — see `BOMI-INV-OPS-01-VERIFICATION-RECORD-001.md`  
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
| Tests | `inv-ops-01-pilot-http-database.spec.ts`, `inv-ops-01-operational-read-openapi.spec.ts`, `scripts/database/inv-ops-01-disposable-pilot-test.mjs` |

---

## Gate matrix (post-verification)

| Gate | Verdict | Notes |
|------|---------|-------|
| G0 | **PASS** | Commit/scopedelivery per mandate |
| G1 | **PASS** | Typecheck + builds |
| G2 | **PARTIAL** | Pilot HTTP A,B,D,E,F,G; partial receive **BLOCKED** (schema) |
| G3 | **PASS** | Tenant **403**; scope checks on new GETs |
| G4 | **PASS** | Inventory/procurement PWA review |
| G5 | **PARTIAL** | Core-api isolation 8 pass / 3 fail (pre-existing signal; see verification record) |
| G6 | **PASS** | Disposable pilot **7/7** via `pnpm test:inv-ops-01-pilot-http` |
| G7 | **PASS** | Implementation + verification records |

---

## Pilot readiness

**Local/disposable:** **Proven** for scenarios A, B, D, E, F, G (C partial — documented) after verification remediation.  
**Hosted:** **Not performed**.  
**Business pilot acceptance:** **Not claimed**.

---

## Residuals (preserved)

- SC-ORD COD ×3 — out of scope  
- R9 / `authority_limits` — open  
- IMPL acceptance residuals — open  
- Partial procurement receipts — requires future migration (proposal 001)
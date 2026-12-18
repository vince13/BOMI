# BOMI — Next development portfolio assessment 001

**Date:** 18 December 2026  
**Context:** SC-PAY enters [controlled deferral](storefront-commerce/BOMI-STOREFRONT-COMMERCE-SC-PAY-CONTROLLED-DEFERRAL-001.md); engineering capacity redirected to core operating capabilities.  
**Baseline preserved:** P00–P21 unchanged; no P22; accepted IMPL packages remain accepted.

---

## Executive summary

| Recommended next workstream | **INV-OPS-01 — Inventory & procurement pilot operational depth** |
|-----------------------------|-------------------------------------------------------------------|
| Why first | Universal Core **IMPL-008** is accepted with strong DB isolation; **IMPL-015/016** already expose operational inventory/procurement HTTP + PWA; M6 closed **`inventory.count`** and **`procurement.match_invoice`**. Largest **business-value gap** is day-to-day stock/procurement operator workflows (requisition→receive, alerts, reporting)—not greenfield schema. Testable **without external credentials**. |
| Revisit order | Owner-proposed #2 Finance depth and #3 Sales/fulfilment **follow** once inventory movement discipline is demonstrable for a pilot tenant (aligns with M6 owner lanes O-02 opening stock). |

---

## Part B — Capability audits

### B1 — Inventory & stock (P07/P08 · **IMPL-008** · Stage 3)

| Area | Status | Evidence |
|------|--------|----------|
| Product/stock catalogues | **DB + read APIs** | `inventory_items`, locations; `/api/v1/operational/inventory/*` reads |
| Quantities & locations | **Implemented** | Movement-sum on-hand; `stock-levels` endpoint |
| Goods received / movements | **DB + functions** | `bomi.record_goods_receipt`, `record_stock_movement`; receipt→movement |
| Adjustments / wastage | **DB** (`adjust` kind + reason) | Permission `inventory.adjust`; PWA forms partial |
| Reorder / low-stock alerts | **Missing** | No migration/API for thresholds or notifications |
| Suppliers | **DB** (`suppliers`) | Limited PWA surfacing vs procurement workspace |
| Purchase orders & receiving | **DB complete** | Requisition→order→receipt chain; **HTTP write** via business-control APIs (IMPL-015) |
| Valuation / stock reporting | **Partial** | IMPL-010 reporting reads; no dedicated valuation dashboard |
| Audit trail | **Strong** | Insert-only movements; organisation change audit |
| Permissions | **Strong** | Exact-node grants; tenant isolation scripts |

**Commerce caveat:** Storefront **catalogue availability** (`in_stock` / variant flags) is **SC-CAT/SC-ORD**, not IMPL-008 ledger—a **second stock truth** until an explicit bridge is designed (out of SC-PAY deferral scope).

### B2 — Financial management (P07 · **IMPL-007** · forms **0028/0029**)

| Area | Status |
|------|--------|
| Posted journals, invoices, payments, budgets | **IMPL-007 accepted**; `postFinanceJournal` + DB functions |
| Daily expense / vendors | **Hosted** migrations 0028/0029; forms PWA |
| Cashbook / daily cash position | **Partial** — records exist; dedicated cash-position UX thin |
| AR/AP | **Invoices/payments** separate; full AR/AP aging **not** productized |
| Reconciliation | **Operator** `commerce.payments.reconcile` (INT-01); **not** bank feed reconciliation |
| Provider settlement | **SC-PAY deferred** — intentionally separate from manual cash recording |

M6: **`finance.record_payment`** HTTP + PWA — **COMPLETE** (gap register E-01).

### B3 — Sales, orders & fulfilment (**SC-ORD** · **IMPL-009** F&B)

| Area | Status |
|------|--------|
| Storefront order capture | **SC-ORD accepted** (local + staging operator); public E2E **not** fully verified |
| Lifecycle / concurrency | **Strong** disposable + HTTP tests |
| Delivery / collection | **SC-DEL** + SC-INT-PRE-01 staging scope |
| Payments at checkout | **Architecture complete**; **provider path deferred** |
| F&B service/kitchen | **IMPL-009** + IMPL-015 APIs; D Sams M6 track |
| **Residual** | COD/consent HTTP **3** failures — **SC-ORD**; preserve expected behaviour |

### B4 — Workforce & accountability (**IMPL-004** · **IMPL-005**)

| Area | Status |
|------|--------|
| Org structure, employment, teams | **Accepted** IMPL-004 |
| Permissions / grants | **IMPL-003** + IMPL-018 activation |
| Shifts / attendance / scheduling | **Largely deferred** in product specs — not operational in PWA |
| Approvals / SoD | **IMPL-005**; workflow PWA exists |
| Activity history | Audit + workflow tasks |

### B5 — Management intelligence (**IMPL-010** · **IMPL-011**)

| Area | Status |
|------|--------|
| Operational reporting APIs | **IMPL-010** accepted; residuals open |
| Dashboards | `/reporting`, `/intelligence` PWA routes |
| AI insights | **IMPL-011** accepted; citation rules; must ground in records |
| Exception workflow | M6 **reporting.record_exception** complete |

---

## Part C — Architecture & readiness

### C1 — Universal Core vs industry

| Universal Core (reuse) | Industry modules |
|------------------------|------------------|
| IMPL-003 org/permissions, IMPL-004 workforce, IMPL-005 workflow, IMPL-006 evidence, IMPL-007 finance, **IMPL-008 procurement/inventory/assets**, IMPL-010/011 | IMPL-009 F&B, IMPL-012 Hospitality, IMPL-013 Construction C1–C3; **Workstream G** storefront |
| Operational HTTP pattern: IMPL-014 auth → IMPL-015 writes → IMPL-016 PWA | Industry screens consume same stock/ledger—no duplicate inventory engine |

### C2 — UX / PWA (sample)

| Signal | Finding |
|--------|---------|
| Navigation | Permission-aware shell; storefront + management + industry routes |
| Onboarding | **IMPL-017** accepted (C-18) |
| Dashboard | Home hub; role templates (M6) |
| Inventory/finance pages | Functional **ApiForm** + **DataPanel** patterns—operator-grade polish uneven |
| Storefront | Strong SC-CAT/DEL/ORD; not generic assurance console |
| Gaps | Offline sync deferred (`PLAT-OFFLINE-SYNC`); some hosted-only verification open (M6 S-07/S-08) |

### C3 — Security / integrity (unchanged highlights)

| Topic | Status |
|-------|--------|
| Tenant RLS + FORCE | Core pattern across modules |
| Server-side authZ | Nest authorised session; commerce/webhook pools isolated (SC-PAY) |
| R9 / authority_limits | **Open** per deferred-scope register |
| Webhook ingress | **Gate D PASS** — frozen under deferral |

### C4 — Defects & residuals (retain)

| Item | Treatment |
|------|-----------|
| SC-ORD COD HTTP ×3 | **Open** — SC-ORD; do not weaken consent |
| IMPL-010/011/012/013 residuals | **Open** per acceptance reviews |
| SC-PAY provider path | **Deferred** — not defect |
| M6 owner lanes O-01–O-09 | Pilot readiness — parallel to engineering |

---

## Part D — Ranked priorities (evidence-based)

| Rank | Domain | Implementation status | Programme refs | Recommended scope | Complexity | Ext. credentials? |
|------|--------|----------------------|----------------|-------------------|------------|-------------------|
| **1** | **Inventory & procurement ops** | DB **accepted**; APIs/PWA **partial** | IMPL-008, IMPL-015, IMPL-016, M6 E-02/E-03 | End-to-end operator procurement UX, low-stock signals, movement reports, pilot onboarding docs | **Medium** | **No** |
| **2** | **Financial ops & cash discipline** | Core **accepted**; forms hosted | IMPL-007, 0028/0029, M6 E-01 | Cash position views, expense discipline, manual reconciliation UX (not bank feeds) | **Medium** | **No** |
| **3** | **Sales / fulfilment integration** | SC-ORD **strong**; storefront staging | Workstream G, IMPL-009 | COD residual fix; optional stock-bridge design; dispatch gaps | **Medium–high** | Partial (notifications) |
| **4** | **Workforce accountability** | Core **accepted**; shifts **deferred** | IMPL-004/005 | Assignment visibility, shift MVP spec—not full HR | **High** | **No** |
| **5** | **Management intelligence** | Reporting **accepted** | IMPL-010/011 | Exception dashboards, grounded AI summaries | **Medium** | Optional AI keys |

**Precedence rationale:** Inventory underpins F&B, construction (future C5), and pilot opening stock (M6 O-02). Finance (#2) benefits once stock movements are trustworthy. Sales (#3) should not duplicate stock books. Workforce (#4) and MI (#5) amplify existing data.

---

## Part E — INV-OPS-01 implementation mandate (preparation only — **not authorized to execute**)

**Existing coverage:** Do **not** open new `BOMI-IMPL-019` unless owner assigns; treat as **M6+ operational depth** on IMPL-008/015/016.

### E1 — Business objective

Enable a pilot business to run **daily stock visibility, controlled movements, and procurement receive** in the PWA without spreadsheets—using existing tenant isolation and permissions.

### E2 — In / out of scope

| In | Out |
|----|-----|
| Low-stock threshold config + read-only alerts list | New ledger or second inventory engine |
| Guided requisition → order → receive UX on existing APIs | Hosted DDL without owner backup gate |
| Stock movement / count history reports | Paystack/provider settlement |
| Disposable + HTTP tests for new endpoints (if any) | Commerce catalogue auto-sync to IMPL-008 (design-only note) |

### E3 — Reuse

`apps/web` inventory & procurement pages; `operational-read.controller.ts`; IMPL-015 POST handlers; role templates (`role-templates.ts`).

### E4 — DB / API

Prefer **no migration** in tranche 1 if thresholds can use config tables later; if thresholds need DDL, follow IMPL-017 backup pattern. Any new endpoints under `/api/v1/operational/`.

### E5 — PWA

Extend inventory/procurement workspaces: wizards, empty states, validation messages; preserve polished BOMI UI components.

### E6 — AuthZ

Exact-node permissions unchanged; no client-side grants.

### E7 — Tests

Extend `business-control-food-http-database.spec.ts` patterns; disposable tenant-isolation for any DDL.

### E8 — Acceptance

Pilot operator can complete receive + count + see low-stock list on disposable + staging (read-only hosted checks if authorized later).

### E9 — Documentation

Update implementation register row; operator guide sections.

### E10 — Rollout

Local/disposable first; hosted DDL only with explicit gate.

### E11 — Parallel work packages

| Parallel | Sequential |
|----------|------------|
| UX/mock flows, API contract draft | DDL before threshold features |
| Documentation, test fixtures | PWA after API contract frozen |
| Finance cash-position spec (FIN-OPS-01 prep) | After INV-OPS-01 tranche 1 scope lock |

---

## Part F — Owner decisions required

| # | Decision |
|---|----------|
| 1 | Approve **INV-OPS-01** execution (or alternate ranking) |
| 2 | Whether tranche 1 includes **DDL** for reorder thresholds |
| 3 | Whether to prioritize **SC-ORD COD residual** in same programme |
| 4 | Reopen SC-PAY when Paystack test credentials available (resumption checklist) |

---

## Verification performed for this assessment

- Read-only repository inspection (docs, `apps/server`, `apps/web`, registers).
- **No** hosted Supabase/Render/Vercel changes; **no** provider calls.
- SC-PAY deferral documentation only (separate commits).
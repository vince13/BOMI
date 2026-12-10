# BOMI — MVP user-ready gap register

**Updated:** 10 December 2026 (hosted D Sams write + two-actor exception PASS)  
**Purpose:** Detail mirror for **Milestone 6** in [BOMI-MVP-LAUNCH-TRACKER-001.md](./BOMI-MVP-LAUNCH-TRACKER-001.md). Progress is marked on the **tracker** first; update this file when closing M6 / step **6.26**.

**Already met (do not re-do):** Milestones 1–4 programme; M0/M1; launch spine (activate, People/Access, grants templates); production stack (Vercel + Render + Postgres); F&B dispatch/return HTTP+PWA (P11); premium PWA UX phases 1–4; D Sams tenant `b98b020f-…`.

---

## A. Engineering — product gaps (this programme)

| ID | Gap | Status | Notes |
|----|-----|--------|-------|
| **E-01** | `finance.record_payment` HTTP + PWA | ✅ **COMPLETE** | `POST …/finance/payments`; Finance workspace form |
| **E-02** | `inventory.count` HTTP + PWA | ✅ **COMPLETE** | `POST …/inventory/counts`; snapshot on-hand; no auto adjust |
| **E-03** | `procurement.match_invoice` HTTP + PWA | ✅ **COMPLETE** | `POST …/procurement/invoice-matches` |
| **E-04** | `reporting.record_exception` / `review_exception` HTTP + PWA | ✅ **COMPLETE** | `POST …/operational/reporting/exceptions` (+ reviews) |
| **E-05** | Production web deploy (latest UI) | 📋 **OWNER/OPS** | Vercel deploy — tracker **6.07** |
| **E-06** | Render invite env + DB **0022** | ✅ **COMPLETE** | `SUPABASE_URL` + service role on Render **BOMI**; `pnpm m6:invite-posture` PASS — tracker **6.08** |
| **E-07** | Automated API tests for new writes | ✅ **COMPLETE** | OpenAPI + IMPL-015 HTTP PG |
| **E-05b** | Role templates + grant backfill script | ✅ **COMPLETE** | `pnpm m6:grant-delta`; tracker **6.05** 🟡 until run on D Sams |
| **E-05c** | Hosted smoke script | ✅ **COMPLETE** | `pnpm mvp:user-ready-smoke`, `m6:dsams-write-smoke`, `m6:hosted-suite`; tracker **6.10** / **6.21** |
| **E-08** | Residual UI polish (evidence detail, workflow forms) | ⏸ **OPTIONAL** | Not pilot blockers |

**Explicitly out of scope for MVP user-ready:** `authority_limits`, POS/pricing, cancellation semantics, partial receipt object, production planning/variance automation, attendance, GATE-PROD, RES programme closure.

---

## B. Owner / Gate F (not implementable in code)

| ID | Item | Status |
|----|------|--------|
| **O-01** | Gate B workbook **VALIDATED** | 🟡 Provisional intake |
| **O-02** | Physical opening stock count + sign-off | 📋 Deferred |
| **O-03** | Opening finance balances reconciled | 📋 Deferred |
| **O-04** | Training + parallel run (WP5 checklists) | 📋 Deferred |
| **O-05** | Gate F go-live authorisation (O-14) | 📋 Deferred |
| **O-06** | External cash/bank SOP content filled | 📋 Template only |
| **O-07** | Ndidi (and staff) login invites accepted | 🟡 Partial |

---

## C. Infrastructure / assurance (parallel; not all required for “pilot user-ready”)

| ID | Item | Status |
|----|------|--------|
| **I-01** | R9 hosted verification full closure | 🟡 M4 accepted residual |
| **I-02** | R2 evidence bytes live + checksum round-trip | 🟡 Upload UI exists; env-dependent |
| **I-03** | RES-1–8 programme | ❌ Not started |
| **I-04** | PITR / paired restore drill | 📋 M3-O-09/10 |
| **I-05** | GATE-PROD directive | ⏸ Deferred |

---

## D. Definition: “MVP user-ready” (recommended wording)

**Met when:** A–E engineering rows **E-01–E-04** ✅, production deploy **E-05**, invites path **E-06** or documented workaround, D Sams admin can complete daily spine without SQL; owner accepts pilot policy and Gate F plan.

**Not implied:** live trading sign-off, GATE-PROD, or full assurance closure.

---

## Changelog

| Date | Update |
|------|--------|
| 2026-12-10 | Register created; E-01–E-04 implementation started |
| 2026-12-10 | Mapped to tracker **Milestone 6** steps 6.01–6.26 |
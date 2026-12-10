# BOMI — MVP user-ready gap register

**Updated:** 10 December 2026 — **M6 active** (engineering + standard deploy + owner lanes)  
**Purpose:** Detail mirror for **Milestone 6** in [BOMI-MVP-LAUNCH-TRACKER-001.md](./BOMI-MVP-LAUNCH-TRACKER-001.md). Progress is marked on the **tracker** first; **open** rows stay open until criteria met.

**Already met (do not re-do):** Milestones 1–4 programme; M0/M1; launch spine; production stack; F&B dispatch/return; premium PWA UX; D Sams tenant `b98b020f-…`; M6 hosted suite + invites + 0022.

---

## A. Engineering — product gaps (this programme)

| ID | Gap | Status | Notes |
|----|-----|--------|-------|
| **E-01** | `finance.record_payment` HTTP + PWA | ✅ **COMPLETE** | |
| **E-02** | `inventory.count` HTTP + PWA | ✅ **COMPLETE** | |
| **E-03** | `procurement.match_invoice` HTTP + PWA | ✅ **COMPLETE** | |
| **E-04** | `reporting.record_exception` / `review_exception` HTTP + PWA | ✅ **COMPLETE** | |
| **E-05** | Production web deploy (latest UI) | 🟡 **PARTIAL** | Routes: `m6:pwa-probe` — forms/MR: **6.07**, **6.23** or **6.34** |
| **E-06** | Render invite env + DB **0022** | ✅ **COMPLETE** | tracker **6.08**; re-verify via **S-03** each release |
| **E-07** | Automated API tests for new writes | ✅ **COMPLETE** | |
| **E-05b** | Role templates + grant backfill | ✅ **COMPLETE** | tracker **6.05** |
| **E-05c** | Hosted smoke / suite | ✅ **COMPLETE** | `m6:hosted-suite` — **6.10**, **6.19–6.22** |
| **E-08** | Residual UI polish | ⏸ **OPTIONAL** | Not pilot blockers |

---

## B. Owner / Gate F (not implementable in code)

| ID | Item | Status |
|----|------|--------|
| **O-01** | Gate B workbook **VALIDATED** | 📋 Scheduled — [M6 owner programme](./BOMI-M6-OWNER-PROGRAMME-001.md) |
| **O-02** | Physical opening stock count | 📋 Scheduled |
| **O-03** | Opening finance balances | 📋 Scheduled |
| **O-04** | Training + parallel run | 📋 Scheduled |
| **O-05** | Gate F go-live authorisation | 📋 Scheduled |
| **O-06** | External cash/bank SOP | 📋 Template only |
| **O-07** | Staff logins accepted | 🟡 Partial — invites path **6.08** ✅ |
| **O-08** | MR witness (**6.23**) | 📋 [MR walkthrough](./BOMI-M6-DSAMS-MR-WALKTHROUGH-001.md) |
| **O-09** | Owner MVP declaration signature (**6.25**) | 📋 [M3 template](./BOMI-MILESTONE-3-MVP-LAUNCH-DECLARATION-TEMPLATE-001.md) |

---

## C. Infrastructure / assurance

| ID | Item | Status |
|----|------|--------|
| **I-01** | R9 hosted verification | ✅ **ACCEPTED_RESIDUAL** — **6.24** |
| **I-02** | R2 evidence bytes | ✅ **COMPLETE** — `m6:r2-posture` Render R2 configured |
| **I-03** | RES programme | ❌ Not started |
| **I-04** | PITR / restore drill | 📋 M3-O-09/10 |
| **I-05** | GATE-PROD | ⏸ Deferred |

---

## D. Definition: “MVP user-ready”

**Engineering met (10 Dec 2026):** E-01–E-04, E-06–E-07, E-05b/c, I-02, hosted API verification — see [engineering declaration](./BOMI-M6-MVP-USER-READY-ENGINEERING-DECLARATION-001.md).

**Standard deploy (repeatable):** section **E** — run `pnpm mvp:standard-deploy-preflight` each release; record evidence for **6.33**.

**Owner remaining:** O-01–O-09, Gate F programme.

---

## E. Standard production deployment (tracker **6.27–6.35**)

Doc: [BOMI-MVP-STANDARD-DEPLOYMENT-PACKAGE-001.md](./BOMI-MVP-STANDARD-DEPLOYMENT-PACKAGE-001.md)

| ID | Gap | Status | Notes |
|----|-----|--------|-------|
| **S-01** | Env contract (Render / Vercel / local) documented | ✅ **COMPLETE** | `.env.example`, STD deploy doc |
| **S-02** | Blueprint parity (`render.yaml`) | ✅ **COMPLETE** | Supabase + R2 + JWT |
| **S-03** | DDL **0022** on hosted + reconcile gate | 🟡 **PARTIAL** | `pnpm db:reconcile-impl-018`; applied prod Dec 2026 |
| **S-04** | Local env verify script | ✅ **COMPLETE** | `pnpm mvp:verify-deploy-env` |
| **S-05** | Unified preflight (reconcile + suite) | ✅ **COMPLETE** | `pnpm mvp:standard-deploy-preflight` |
| **S-06** | Invite / session error HTTP mapping | ✅ **COMPLETE** | `AuthorisedSessionError` → 403/503 |
| **S-07** | Post-deploy evidence per release | 📋 **OPEN** | Run preflight; save `evidence/BOMI-M6-HOSTED-CLOSEOUT-*.json` — **6.33** |
| **S-08** | PWA production forms automation | 📋 **OPEN** | `pnpm m6:pwa-forms` or owner MR **6.23** |

---

## Changelog

| Date | Update |
|------|--------|
| 2026-12-10 | Register created |
| 2026-12-10 | **6.26 closeout** — engineering rows closed; owner rows O-08/O-09 added |
| 2026-12-10 | **Section E** — standard deploy gaps S-01–S-08; E-05 reopened to partial |
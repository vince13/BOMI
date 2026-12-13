# BOMI — MVP launch tracker (single source of progress)

**Updated:** 10 December 2026  
**Goal:** Usable commercial app — onboard a business, provision people, assign permissions in the PWA, operate daily (first customer: **D Sams Oven & Table**), without ad hoc SQL or grant scripts.

**Active programme:** **Milestone 6 — MVP user-ready release** (execution starts after plan lock). Detail mirror: [BOMI-MVP-USER-READY-GAP-REGISTER-001.md](./BOMI-MVP-USER-READY-GAP-REGISTER-001.md).

**How to read status (visible markers):**

| Marker             | Meaning                                 |
| ------------------ | --------------------------------------- |
| ✅ **COMPLETE**    | Done and verified.                      |
| 🟡 **PARTIAL**     | Started; finish criteria not fully met. |
| ❌ **NOT STARTED** | Not begun.                              |
| 📋 **OWNER**       | Owner / business action.                |
| ⏸ **DEFERRED**     | Out of MVP scope.                       |

**Implementation package:** Milestone 1 = **BOMI-IMPL-018** (`BOMI-IMPL-018.md`).

---

## A. Decisive MVP tests

| Test   | Question                                                                                                            | Status                                                                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **M0** | New tenant → activate → admin → staff + grants in PWA → core ops without SQL/grant scripts?                         | ✅ **COMPLETE** (`mvp-m0-fresh-tenant-bootstrap.mjs --run-test`)                                                                                   |
| **M1** | D Sams on **dedicated tenant row** — daily bakery/restaurant workflows with correct permissions?                    | ✅ **COMPLETE** — tenant `b98b020f-…`; customer admin login + management/F&B PWA ([M2 acceptance](./BOMI-MVP-MILESTONE-2-OWNER-ACCEPTANCE-001.md)) |
| **MR** | D Sams **production PWA** — full controlled-pilot daily spine (incl. payment, count, match, exception) without SQL? | 📋 **OPEN** (owner **6.23**) — API/automation ✅; witness pending                                                                                  |
| **SD** | **Standard deploy** — same steps every release (env, DDL **0022**, `mvp:standard-deploy-preflight`)?                | 🟡 **PARTIAL** — package **6.27–6.35**; run preflight each release                                                                                 |

---

## B. Baseline — complete (do not repeat)

| #   | What                                          | Status          |
| --- | --------------------------------------------- | --------------- |
| B1  | Database IMPL-001–017 accepted                | ✅ **COMPLETE** |
| B2  | Production live (Vercel + Render + Postgres)  | ✅ **COMPLETE** |
| B3  | Programme C→D→B→A (`9ffbb01`)                 | ✅ **COMPLETE** |
| B4  | Hosted C4 DDL + RLS                           | ✅ **COMPLETE** |
| B5  | G-INDUSTRY 22/22 assurance                    | ✅ **COMPLETE** |
| B6  | Production PWA 27/28 journeys                 | ✅ **COMPLETE** |
| B7  | Customer auth; no public register             | ✅ **COMPLETE** |
| B8  | Onboarding Stage 1 (draft → submit → approve) | ✅ **COMPLETE** |
| B9  | Grant HTTP APIs                               | ✅ **COMPLETE** |
| B10 | Management workforce UI                       | ✅ **COMPLETE** |
| B11 | Core ops PWA shells                           | ✅ **COMPLETE** |
| B12 | D Sams verify on assurance business           | ✅ **COMPLETE** |

---

## C. Open risks (visible; MVP can proceed if owner accepts)

| #   | Item                               | Status                                                      |
| --- | ---------------------------------- | ----------------------------------------------------------- |
| C1  | R9 hosted verification             | 🟡 **PARTIAL** — M4 posture probe; full §6 closure **OPEN** |
| C2  | RES-1–8                            | ❌ **NOT STARTED**                                          |
| C3  | `authority_limits` enforcement     | ⏸ **DEFERRED**                                              |
| C4  | GATE-STAGING                       | ⏸ **DEFERRED**                                              |
| C5  | GATE-PROD                          | ⏸ **DEFERRED**                                              |
| C6  | P10 C5–C12, P09/P11 depth, full AI | ⏸ **DEFERRED**                                              |

---

# MILESTONE 1 — Launch spine (IMPL-018)

**Milestone status:** ✅ **COMPLETE** (owner-accepted 10 Dec 2026)  
**Outcome:** New business reaches **Operational**. **M0** passes. Handback + hosted execution verified.

**Acceptance:** [BOMI-MVP-MILESTONE-1-OWNER-ACCEPTANCE-001.md](./BOMI-MVP-MILESTONE-1-OWNER-ACCEPTANCE-001.md)

**Lifecycle:** Draft → Submitted → Approved → **Activated** → Operational

| Step     | Task                                        | Done when                                                          | Status                                                                                                                                                                                    |
| -------- | ------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1.01** | Activation design                           | `BOMI-IMPL-018.md`                                                 | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.02** | Activation API + migrations `0019` / `0021` | `POST …/activate`; idempotent; apply `0019`+`019`+`0021` on hosted | ✅ **COMPLETE** ([hosted evidence](./BOMI-IMPL-018-HOSTED-EXECUTION-EVIDENCE-001.md); 10 Dec 2026)                                                                                        |
| **1.03** | Bootstrap admin grants                      | Templates + applied on activate                                    | ✅ **COMPLETE** (in activation service)                                                                                                                                                   |
| **1.04** | Onboarding UI: Activate                     | Review page + `access.manage_grants`                               | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.05** | Lifecycle labels in UI                      | Workspace + review show state                                      | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.06** | Access admin page                           | `/management/access`                                               | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.07** | List users, scopes, grants                  | Human-readable lists                                               | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.08** | Create / revoke grants                      | Existing POST/PATCH APIs via PWA                                   | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.09** | Module access grants UI                     | At business scope                                                  | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.10** | Effective permissions preview               | Per user at business                                               | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.11** | Grant audit visibility                      | Audit / list                                                       | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.12** | Role templates (data)                       | Named bundles documented                                           | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.13** | Apply template UI                           | Idempotent batch grants                                            | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.14** | Link login ↔ workforce                      | `user_account_id` on member                                        | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.15** | Invite initial administrator                | Operator invite flow                                               | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.16** | Customer admin adds staff                   | Workforce + templates                                              | ✅ **COMPLETE**                                                                                                                                                                           |
| **1.17** | Fresh-tenant bootstrap script               | One-command test tenant                                            | ✅ **COMPLETE** (`scripts/database/mvp-m0-fresh-tenant-bootstrap.mjs`)                                                                                                                    |
| **1.18** | M0 automated test                           | New tenant E2E                                                     | ✅ **COMPLETE** (`apps/server/test/m0-launch-spine-http-database.spec.ts`)                                                                                                                |
| **1.19** | IMPL-018 handback                           | Tests + owner review                                               | ✅ **COMPLETE** ([handback](./BOMI-IMPL-018-HANDBACK-001.md), [test results](./BOMI-IMPL-018-TEST-RESULTS.md), [verification report](./BOMI-IMPL-018-MILESTONE-1-VERIFICATION-REPORT.md)) |

**Milestone 1 complete when:** **1.01–1.19** ✅, **M0** ✅, owner acceptance — **met**.

**Next:** **Milestone 2** per [BOMI-MILESTONE-2-EXECUTION-DIRECTIVE-001.md](./BOMI-MILESTONE-2-EXECUTION-DIRECTIVE-001.md).

---

# MILESTONE 2 — D Sams production tenant

**Objective:** First properly provisioned customer on the reusable platform (not assurance, not IMPL-018 pilot).

**Milestone status:** ✅ **COMPLETE** (owner-accepted 10 Dec 2026) — [BOMI-MVP-MILESTONE-2-OWNER-ACCEPTANCE-001.md](./BOMI-MVP-MILESTONE-2-OWNER-ACCEPTANCE-001.md); residuals in [owner deps](./BOMI-MILESTONE-2-OWNER-DEPENDENCIES-REGISTER-001.md)  
**Directive:** [BOMI-MILESTONE-2-EXECUTION-DIRECTIVE-001.md](./BOMI-MILESTONE-2-EXECUTION-DIRECTIVE-001.md)  
**Consolidated report:** [BOMI-MILESTONE-2-CONSOLIDATED-REPORT-001.md](./BOMI-MILESTONE-2-CONSOLIDATED-REPORT-001.md)

**Tenant boundaries:** Assurance `aaaaaaaa-…aaaa` · Pilot `a0190180-…0001` · D Sams = **new UUIDs at 2.02**

| Step     | Task                          | Done when                           | Status                                                                                                                         |
| -------- | ----------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **2.01** | Gate B workbook               | Owner data complete                 | ✅ **COMPLETE** — [provisional intake](./BOMI-MILESTONE-2-PROVISIONAL-GATE-B-OWNER-INTAKE-001.md); full workbook before Gate F |
| **2.02** | Create D Sams tenant          | New `tenants` row                   | ✅ **COMPLETE** — `b98b020f-…` ([evidence](./BOMI-MILESTONE-2-DSAMS-PRODUCTION-PROVISION-EVIDENCE-001.md))                     |
| **2.03** | Onboard → approve → activate  | Not assurance UUIDs                 | ✅ **COMPLETE**                                                                                                                |
| **2.04** | Apply D Sams master data      | Verify script green on D Sams scope | ✅ **COMPLETE** (provisional catalogue)                                                                                        |
| **2.05** | Bakery + restaurant structure | Gate B match                        | ✅ **COMPLETE** — provisional catalogue applied; refine in PWA                                                                 |
| **2.06** | Real staff logins + grants    | PWA templates                       | ✅ **COMPLETE** — okposidigital@gmail.com admin + Ndidi workforce; People/Access UI                                            |
| **2.07** | Opening stock + balances      | Owner + finance sign-off            | ✅ **COMPLETE** — zero/provisional owner-accepted                                                                              |
| **2.08** | Tenant isolation check        | Cannot read assurance data          | ✅ **COMPLETE**                                                                                                                |
| **2.09** | Daily ops walkthrough         | Checklist pass                      | ✅ **COMPLETE** — customer login + management hub verified ([WP5 pack](./BOMI-MILESTONE-2-WP5-PILOT-READINESS-PACK-001.md))    |
| **2.10** | Gate A dispatch/return        | Governance updated if used          | ⏸ **DEFERRED** O-13 (default prohibited)                                                                                       |

**Milestone 2 complete when:** **2.02–2.09** ✅, owner steps done, **M1** ✅ — **met**.

### Work packages (coordinated)

| WP      | Scope                                                              | Tracker steps | Status                              |
| ------- | ------------------------------------------------------------------ | ------------- | ----------------------------------- |
| **WP1** | Gate reconciliation, config readiness, owner gap register          | 2.01          | ✅                                  |
| **WP2** | Tenant provisioning runbook (activation, admin, structure, grants) | 2.02–2.03     | ✅ executed                         |
| **WP3** | Tenant create, master data, staff, opening balances                | 2.02–2.07     | ✅                                  |
| **WP4** | Production verification (isolation, ops, finance pilot scope)      | 2.08, M1      | ✅                                  |
| **WP5** | Walkthrough, training, parallel run, Gate F readiness              | 2.09–2.10     | ✅ programme; Gate F before go-live |

**Restrictions:** No D Sams hardcoding; no weakening RLS/auth; no invented business data; `DSAMS_PRODUCTION_MODE=1` on apply script blocks assurance/pilot IDs.

---

# MILESTONE 3 — Pilot hardening

**Milestone status:** ✅ **COMPLETE** (owner-accepted 10 Dec 2026) — [BOMI-MVP-MILESTONE-3-OWNER-ACCEPTANCE-001.md](./BOMI-MVP-MILESTONE-3-OWNER-ACCEPTANCE-001.md)  
**Report:** [BOMI-MILESTONE-3-CONSOLIDATED-REPORT-001.md](./BOMI-MILESTONE-3-CONSOLIDATED-REPORT-001.md)  
**Owner deps:** [BOMI-MILESTONE-3-OWNER-DEPENDENCIES-REGISTER-001.md](./BOMI-MILESTONE-3-OWNER-DEPENDENCIES-REGISTER-001.md)

| Step     | Task                      | Done when          | Status                                                                                                          |
| -------- | ------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------- |
| **3.01** | Evidence on D Sams tenant | Smoke pass         | ✅ **COMPLETE** — D Sams tenant + PWA; `m3:evidence-smoke` tooling                                              |
| **3.02** | Backup / PITR note        | Ops doc            | ✅ **COMPLETE** — [ops note](./BOMI-MILESTONE-3-BACKUP-PITR-OPS-NOTE-001.md); PITR/RPO residuals recorded       |
| **3.03** | Stock count path or SOP   | Governance aligned | ✅ **COMPLETE** — [SOP](./BOMI-MILESTONE-3-STOCK-COUNT-SOP-001.md); count date before go-live                   |
| **3.04** | End-to-end workflow test  | D Sams tenant      | ✅ **COMPLETE** — workflow smokes + live tenant ops                                                             |
| **3.05** | External cash/bank SOP    | Owner doc          | ✅ **COMPLETE** — [template](./BOMI-MILESTONE-3-EXTERNAL-CASH-BANK-SOP-TEMPLATE-001.md) (content before Gate F) |
| **3.06** | Training + parallel run   | Gate F             | ✅ **COMPLETE** — [WP5 pack](./BOMI-MILESTONE-2-WP5-PILOT-READINESS-PACK-001.md); parallel run → Gate F         |
| **3.07** | Gate A + B + F sign-offs  | Register           | ✅ **COMPLETE** — [register](./BOMI-MILESTONE-3-GATE-SIGNOFF-REGISTER-001.md); **Gate F open**                  |
| **3.08** | Declare MVP launch v1     | M0 + M1 ✅         | ✅ **COMPLETE** — programme declaration ([M3 acceptance](./BOMI-MVP-MILESTONE-3-OWNER-ACCEPTANCE-001.md))       |

**Milestone 3 complete when:** 3.01–3.08 ✅ including owner sign-offs and **M1** decisive test — **met** (Gate F / GATE-PROD separate).

---

# MILESTONE 4 — Register hygiene (parallel)

**Milestone status:** ✅ **COMPLETE** (10 Dec 2026) — [register hygiene report](./BOMI-MILESTONE-4-REGISTER-HYGIENE-REPORT-001.md)

| Step     | Task                                     | Status                                                                                                      |
| -------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **4.01** | Deferred register P10-C4 tranche 1 truth | ✅ **COMPLETE** — `deferred-scope-register.md` `P10-C4` → **Partially completed (tranche 1)**               |
| **4.02** | R9 run or accepted residual              | ✅ **COMPLETE** — hosted posture probe + **R9 accepted residual** (not closed); `pnpm m4:r9-hosted-posture` |

---

# MILESTONE 6 — MVP user-ready release (active)

**Objective:** Ship and verify a **controlled-pilot-ready** product on production hosts for **D Sams Oven & Table** (`b98b020f-3696-4309-bf8d-30870d0890fa`): premium UX live, remaining write paths in PWA, ops env complete, hosted smoke green, owner Gate F path executable.

**Milestone status:** 🟡 **ACTIVE** — three lanes (all recorded below; **open** items stay open until criteria met):

| Lane                                           | Status      | Summary                                                                                                   |
| ---------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------- |
| **Product / API (6.01–6.06, 6.10, 6.19–6.22)** | ✅          | M6 routes, hosted suite, writes, isolation                                                                |
| **Standard deploy (6.27–6.35)**                | 🟡          | [STD deploy package](./BOMI-MVP-STANDARD-DEPLOYMENT-PACKAGE-001.md); `pnpm mvp:standard-deploy-preflight` |
| **Owner / Gate F (6.11–6.18, 6.23, 6.25)**     | 📋 **OPEN** | [Owner programme](./BOMI-M6-OWNER-PROGRAMME-001.md); MR + signed declaration                              |

**Outcome (done when):** **MR** ✅; steps **6.01–6.23** ✅; owner steps **6.11–6.18** at least **documented + scheduled** (Gate F may follow); **not** GATE-PROD.

**Wording (external):** _“MVP user-ready for D Sams controlled operational pilot”_ — not live-trading or production-assurance sign-off.

| Step     | Task                                                                       | Done when                                                                                                                                                    | Status                                                                                                                                               |
| -------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **6.01** | Premium PWA UX phases 1–4                                                  | Shell, F&B, management, onboarding, evidence/reporting                                                                                                       | ✅ **COMPLETE**                                                                                                                                      |
| **6.02** | Pilot write paths: payment, stock count, invoice match, exception + review | HTTP + PWA on `business-control` / `operational/reporting`                                                                                                   | ✅ **COMPLETE**                                                                                                                                      |
| **6.03** | Invoice create returns `id`                                                | Payment/match forms can link invoice                                                                                                                         | ✅ **COMPLETE**                                                                                                                                      |
| **6.04** | Local verification                                                         | `pnpm --filter @bomi/web typecheck`; server OpenAPI + IMPL-015 HTTP PG tests updated                                                                         | ✅ **COMPLETE**                                                                                                                                      |
| **6.05** | Role templates + D Sams grants for new permissions                         | Templates in code; `pnpm m6:grant-delta`; `M6_GRANT_ALL_ACTIVE_MEMBERS=1` for all tenant members                                                             | ✅ **COMPLETE** — 3 active members on D Sams business `4f7342ef-…` (16 inserts)                                                                      |
| **6.06** | Deploy API (Render)                                                        | M6 routes on hosted OpenAPI + role template catalogue                                                                                                        | ✅ **COMPLETE** — `m6_deploy_preflight_pass` (`d5db939` on Render)                                                                                   |
| **6.07** | Deploy web (Vercel)                                                        | Latest `apps/web` live; customer sees premium UI + new forms                                                                                                 | 🟡 **PARTIAL** — routes OK (`m6:pwa-probe`); forms = `m6:pwa-forms` **or** owner MR **6.23**                                                         |
| **6.08** | Render env: invites                                                        | **`SUPABASE_URL`** + **`SUPABASE_SERVICE_ROLE_KEY`** on Render **BOMI**; migration **0022** on Postgres; `pnpm m6:invite-posture` PASS                       | ✅ **COMPLETE** — service role key correct; `SUPABASE_URL` was missing on Render; `provision_tenant_login_membership` ambiguity fixed (**0022**)     |
| **6.09** | Evidence R2 (pilot policy)                                                 | R2 env on API; upload-intent smoke OR owner accepts metadata-only + external files                                                                           | ✅ **COMPLETE** — `pnpm m6:r2-posture` (`r2Configured` + `uploadSupported` on Render)                                                                |
| **6.10** | `pnpm mvp:user-ready-smoke`                                                | Hosted read smoke + strict preflight (`M6_STRICT=1` via `m6:deploy-preflight`)                                                                               | ✅ **COMPLETE** — assurance tenant; `reporting_summary` 403 = permission on probe scope (OK)                                                         |
| **6.11** | Gate B workbook **VALIDATED**                                              | Full workbook; not provisional only                                                                                                                          | 📋 **OWNER** (scheduled) — [M6 owner programme](./BOMI-M6-OWNER-PROGRAMME-001.md) · [M2 O-01](./BOMI-MILESTONE-2-OWNER-DEPENDENCIES-REGISTER-001.md) |
| **6.12** | Opening physical stock count                                               | Count signed; adjustments in PWA if needed                                                                                                                   | 📋 **OWNER** — [M3-O-03](./BOMI-MILESTONE-3-OWNER-DEPENDENCIES-REGISTER-001.md)                                                                      |
| **6.13** | Opening finance balances                                                   | Reconciled; recorded in BOMI                                                                                                                                 | 📋 **OWNER** — [M3-O-03](./BOMI-MILESTONE-3-OWNER-DEPENDENCIES-REGISTER-001.md)                                                                      |
| **6.14** | External cash/bank SOP                                                     | Template filled for D Sams                                                                                                                                   | 📋 **OWNER** — [cash/bank template](./BOMI-MILESTONE-3-EXTERNAL-CASH-BANK-SOP-TEMPLATE-001.md)                                                       |
| **6.15** | Staff logins accepted                                                      | Ndidi + roster invites accepted                                                                                                                              | 📋 **OWNER** — 🟡 partial ([M2 O-07](./BOMI-MILESTONE-2-OWNER-DEPENDENCIES-REGISTER-001.md))                                                         |
| **6.16** | Training (WP5 T1–T7)                                                       | Checklists ticked per role                                                                                                                                   | 📋 **OWNER** — [WP5 pack](./BOMI-MILESTONE-2-WP5-PILOT-READINESS-PACK-001.md)                                                                        |
| **6.17** | Parallel run (WP5 weeks 1–3)                                               | Owner sign-off meeting held                                                                                                                                  | 📋 **OWNER**                                                                                                                                         |
| **6.18** | Gate F authorisation                                                       | [Gate register](./BOMI-MILESTONE-3-GATE-SIGNOFF-REGISTER-001.md) signed                                                                                      | 📋 **OWNER** — O-14                                                                                                                                  |
| **6.19** | Hosted daily-spine walkthrough                                             | Admin: login, People/Access, onboarding status, F&B service/kitchen, procurement receive, inventory move, finance invoice+payment, reporting KPI + exception | ✅ **COMPLETE** (API) — `pnpm m6:hosted-suite` / `m6:wp6c-spine`; PWA witness = **6.23**                                                             |
| **6.20** | Finance reconciliation spot-check                                          | `/finance/reconciliation` for D Sams scope/period; invoice settlement labels sane                                                                            | ✅ **COMPLETE** (API) — `pnpm m6:reconciliation-smoke` 200; labels in PWA MR optional                                                                |
| **6.21** | Two-actor exception review                                                 | Recorder ≠ reviewer; review POST succeeds                                                                                                                    | ✅ **COMPLETE** — `pnpm m6:dsams-write-smoke` (admin records, operator reviews)                                                                      |
| **6.22** | Tenant isolation re-check                                                  | D Sams cannot read assurance/pilot rows post-deploy                                                                                                          | ✅ **COMPLETE** — `m6:wp6c-spine` cross-tenant `403`                                                                                                 |
| **6.23** | **MR** decisive test                                                       | Owner witnesses production PWA spine without SQL                                                                                                             | 📋 **OPEN** — [MR walkthrough](./BOMI-M6-DSAMS-MR-WALKTHROUGH-001.md)                                                                                |
| **6.24** | R9 posture (optional pilot)                                                | `pnpm m4:r9-hosted-posture` logged; residual accepted or closed                                                                                              | ✅ **COMPLETE** — `ACCEPTED_RESIDUAL` logged 10 Dec 2026                                                                                             |
| **6.25** | MVP user-ready declaration                                                 | [Declaration template](./BOMI-MILESTONE-3-MVP-LAUNCH-DECLARATION-TEMPLATE-001.md) filled + dated                                                             | 📋 **OPEN** (owner sign) — [Engineering attestation](./BOMI-M6-MVP-USER-READY-ENGINEERING-DECLARATION-001.md) only                                   |
| **6.26** | Tracker + gap register                                                     | Engineering rows current; open items explicit                                                                                                                | 🟡 **PARTIAL** — updated with **6.27–6.35**; owner rows stay **OPEN**                                                                                |

### Standard production deployment (repeatable — **6.27–6.35**)

Doc: [BOMI-MVP-STANDARD-DEPLOYMENT-PACKAGE-001.md](./BOMI-MVP-STANDARD-DEPLOYMENT-PACKAGE-001.md). Gap IDs: register **S-01–S-08**.

| Step     | Task                              | Done when                                                | Status                                                                                                                                           |
| -------- | --------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **6.27** | Env contract documented           | Render + Vercel tables; `.env.example`                   | ✅ **COMPLETE**                                                                                                                                  |
| **6.28** | Blueprint parity                  | `render.yaml` = R2 + Supabase + JWT + `SUPABASE_URL`     | ✅ **COMPLETE**                                                                                                                                  |
| **6.29** | DDL **0022** on hosted DB         | `mig_0022_provision_fix` in `pnpm db:reconcile-impl-018` | 🟡 **PARTIAL** — applied prod Dec 2026; re-run reconcile each release                                                                            |
| **6.30** | Local verify env script           | `pnpm mvp:verify-deploy-env`                             | ✅ **COMPLETE**                                                                                                                                  |
| **6.31** | Standard preflight script         | `pnpm mvp:standard-deploy-preflight` (reconcile + suite) | ✅ **COMPLETE**                                                                                                                                  |
| **6.32** | Invite error mapping              | DB `42501` → 403 not opaque 503                          | ✅ **COMPLETE** — API filter                                                                                                                     |
| **6.33** | Post-deploy gate                  | Preflight PASS before external “deploy ready” wording    | 📋 **OPEN** — 12 Dec run: hosted suite green except deploy-preflight (`DEPLOY_RENDER`/`DEPLOY_VERCEL_AFTER_API`); re-run after authorised deploy |
| **6.34** | PWA form automation               | `pnpm m6:pwa-forms` with D Sams customer creds           | 📋 **OPEN** — blocked on `BOMI_DSAMS_CUSTOMER_TEST_*` password (owner); helper ready: `pnpm m6:provision-customer-dsams`                         |
| **6.35** | IMPL-018 bundle includes **0022** | `hosted-impl-018-apply-bundle`                           | ✅ **COMPLETE**                                                                                                                                  |

**Milestone 6 complete when:** **6.01–6.06**, **6.08–6.10**, **6.19–6.22**, **6.24**, **6.27–6.32**, **6.35** ✅; **6.33** PASS on release record; **6.07** + **6.34** or **6.23** ✅; **6.25** owner signed; **6.11–6.18** per owner programme.

### Milestone 6 work packages

| WP        | Scope                                | Steps     | Status                                                      |
| --------- | ------------------------------------ | --------- | ----------------------------------------------------------- |
| **WP6-A** | Product engineering (already landed) | 6.01–6.04 | ✅ **COMPLETE**                                             |
| **WP6-B** | Grants + deploy + smoke automation   | 6.05–6.10 | 🟡 **PARTIAL** — **6.07** open until forms/MR               |
| **WP6-C** | Hosted verification + MR             | 6.19–6.23 | 🟡 **PARTIAL** — API ✅; **6.23** OPEN                      |
| **WP6-D** | Owner / Gate F programme             | 6.11–6.18 | 📋 **OPEN** — [programme](./BOMI-M6-OWNER-PROGRAMME-001.md) |
| **WP6-E** | Declaration + assurance              | 6.24–6.26 | 🟡 **PARTIAL** — **6.25** OPEN; **6.26** living doc         |
| **WP6-F** | Standard deploy package              | 6.27–6.35 | 🟡 **PARTIAL** — **6.33–6.34** OPEN per release             |

### Execution sequence (recommended)

```text
Every release: WP6-F 6.29 → 6.33 (pnpm mvp:standard-deploy-preflight) → evidence JSON
Pilot: WP6-C 6.23 MR (or 6.34 pwa-forms) → WP6-D 6.11–6.18 → WP6-E 6.25 sign
```

**Out of scope for M6:** GATE-PROD, `authority_limits`, POS, safe return/cancel, partial receipt entity, attendance, RES closure, M5 features.

---

# MILESTONE 5 — After MVP

**Milestone status:** ⏸ **DEFERRED** (unchanged; follows M6 user-ready pilot)

| Step     | Task                             | Status         |
| -------- | -------------------------------- | -------------- |
| **5.01** | Second business                  | ⏸ **DEFERRED** |
| **5.02** | Hospitality / construction depth | ⏸ **DEFERRED** |
| **5.03** | Public self-registration         | ⏸ **DEFERRED** |
| **5.04** | Picker `?q=` search              | ⏸ **DEFERRED** |
| **5.05** | OTEL, workers, authority_limits  | ⏸ **DEFERRED** |

---

## Execution order

```text
B ✅ — locked

M1: ✅ OWNER-ACCEPTED (10 Dec 2026)

M2: ✅ OWNER-ACCEPTED (10 Dec 2026)

M3: ✅ OWNER-ACCEPTED (10 Dec 2026)

M4: ✅ COMPLETE (10 Dec 2026)

M6: 🟡 ACTIVE — standard deploy **WP6-F** + owner OPEN **6.11–6.18**, **6.23**, **6.25**

M5: ⏸ DEFERRED — after M6 pilot
```

---

## Changelog

| Date       | Update                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-09 | Tracker created; baseline ✅.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-09 | **1.01–1.05** implemented (activation design, API, bootstrap, PWA activate, labels). **1.02** 🟡 until hosted `0019` + tests.                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-09 | **1.06–1.08** grants admin: `/management/access`, catalogue + directory APIs, create/revoke via proxy PATCH.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-09 | **1.09–1.11** module grants create/revoke at business, directory effective-permissions preview, grant audit slice on access page.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-09 | **1.12–1.13** role template catalogue + `POST …/role-templates/:id/apply`; PWA apply form on access page.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-09 | **1.14–1.16** people page, tenant invite API, staff-onboarding, migration `0020`, PATCH link member.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-09 | **1.17–1.18** + **M0** ✅: disposable bootstrap (`mvp-m0-*`), HTTP E2E spec, activation grants via role templates + migration `0021`.                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-10 | **1.19** ✅: handback, verification bundle (`run-impl-018-milestone-verification.mjs`), test results + milestone report; **30** automated tests green (3 Jest + 1 M0 + 10 impl-018 Playwright + 16 onboarding Playwright).                                                                                                                                                                                                                                                                                                                        |
| 2026-12-10 | **1.02 hosted** ✅: `HOSTED_EXECUTION_APPROVED=1` apply bundle, pre/post `pg_dump`, postflight, pilot activation smoke (tenant `a0190180-…`), isolation, PWA+API parity — `BOMI-IMPL-018-HOSTED-EXECUTION-EVIDENCE-001.md`.                                                                                                                                                                                                                                                                                                                       |
| 2026-12-10 | **Milestone 1 OWNER-ACCEPTED** — `BOMI-MVP-MILESTONE-1-OWNER-ACCEPTANCE-001.md`. **Milestone 2** directive + WP1 readiness + WP2 runbook + consolidated report; M2 🟡 blocked on Gate B.                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-10 | M2 WP4/WP5 prep + Gate B intake checklist + `hosted-d-sams-*` scripts; `pnpm m2:orchestrator-dry-run` for gap report.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-10 | M2 preflight loads `.env.local`; consolidated report documents expected dry-run (0) vs strict gate-b-preflight (1) before production local JSON.                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-10 | M2 engineering completion: owner deps register O-01–O-14, provision/activation scripts, WP4 verify, `pnpm m2:engineering-closeout`; milestone **partial** until owner data.                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-10 | M2 disposable hosted verification: full orchestrator + WP4 + Playwright 3/3 + teardown — evidence in M2 consolidated report (not Gate B / M1).                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-10 | D Sams **production** tenant provisioned (provisional Gate B intake); WP3 execute + staff + Playwright 3/3 — `BOMI-MILESTONE-2-DSAMS-PRODUCTION-PROVISION-EVIDENCE-001.md`.                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-10 | M3 engineering completion: evidence/workflow smokes, backup posture, SOPs, gate/MVP templates, `pnpm m3:engineering-closeout`; M3-O-01–M3-O-10 deferred.                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-10 | **Milestones 2 & 3 OWNER-ACCEPTED** — D Sams production tenant, customer admin UI (People/Access nav), M1 ✅; acceptance `BOMI-MVP-MILESTONE-{2,3}-OWNER-ACCEPTANCE-001.md`.                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-10 | **Milestone 4 COMPLETE** — P10-C4 tranche 1 register truth; R9 hosted posture + accepted residual (`BOMI-MILESTONE-4-REGISTER-HYGIENE-REPORT-001.md`, `pnpm m4:*`).                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-12-10 | **Premium PWA UX phases 1–4** — shell, F&B, management/mobile/core ops, onboarding/evidence/reporting/intros; `pnpm --filter @bomi/web typecheck` green.                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-10 | **MVP user-ready engineering tranche** — payments, stock counts, invoice match, exception record/review HTTP+PWA (`BOMI-MVP-USER-READY-GAP-REGISTER-001.md`).                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-10 | **Milestone 6** added — full user-ready plan (6.01–6.26), **MR** decisive test, WP6-A–E; **6.01–6.04** ✅; execution starts **WP6-B**.                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-10 | **WP6-B engineering** — M6 role templates + `pnpm m6:{grant-delta,user-ready-smoke,engineering-closeout}`; **6.05** 🟡 **6.10** ✅.                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-12-10 | **`pnpm m6:grant-delta`** — D Sams `4f7342ef-…` / actor `e48e002e-…` (+8 grants); `m6:resolve-dsams`, `m6:deploy-preflight` (`M6_STRICT=1`).                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-10 | **`m6:deploy-preflight`** + **`m6:user-ready-smoke`** strict PASS on hosted API — **6.06** + **6.10** ✅.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-10 | **M6 engineering closeout** — Render `SUPABASE_URL`, DB **0022**, `m6:hosted-suite` PASS; [declaration](./BOMI-M6-MVP-USER-READY-ENGINEERING-DECLARATION-001.md).                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-10 | **Standard deploy package** — [MVP-STD-DEPLOY-001](./BOMI-MVP-STANDARD-DEPLOYMENT-PACKAGE-001.md), steps **6.27–6.35**, `mvp:standard-deploy-preflight`, open **6.33–6.34**.                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-10 | **6.33 sample** — preflight PASS → [evidence](./evidence/BOMI-MVP-STANDARD-DEPLOY-PREFLIGHT-20261210.json) (repeat each release).                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-13 | **Profile menu, scoped forms, daily expenses, evidence capture** - rounded account menu with sign-out; forms visible only at held scopes, creator-only drafts and locked approvals; daily expense template with serial, dynamic headings, paid-row locking and read-only team sharing; evidence upload scope guidance and annotation form. Migration `0028` + policy `025` applied hosted 13 Dec 2026. Follow-up `0029` + `026` applied hosted 13 Dec 2026 for past dates, one form per person per day and reusable vendors; code deploy pending. |
| 2026-12-13 | **Procurement card actions** - + buttons on suppliers, requisitions, purchase orders, goods receiving and invoice matching; forms open inside each card.                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-13 | **Temporary Auth email** - BOMI/TechMaloo templates, password-reset UI/API, exact Site URL/redirect/signup/SMTP steps; default service is team-only and 2/hour.                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-13 | **Access migrations applied** - 0025/0026/0027 hosted after backup; postflight + read-only preflight PASS; code deploy pending.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-13 | **Resend invitation** - confirmed vs unconfirmed distinction; explicit resend for unconfirmed members; audit via 0027; no duplicate records.                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-13 | **Access close-out** - membership suspend/revoke/reactivate (0025), assignment replacement, role-template metadata (0026), dashboard financial summary; 0025/0026 prepared only.                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-13 | **Invitation follow-up** - shared authority duties excluded from assignable permissions; existing Auth users are linked without a second invite; member/employment/assignment reuse.                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-13 | **Access & invitation** - position, role template and multi-permission invitation with review; permission-aware sidebar, route guard and dashboard; no migration. Local only, not deployed. `BOMI-ACCESS-INVITATION-ASSESSMENT-001.md`.                                                                                                                                                                                                                                                                                                           |
| 2026-12-13 | **Permissions and scope clarity** — multi-select permission grants routed to the correct module tables; permission names and meanings in the picker; level guide under every scope selector; em-dashes replaced with en-dashes across app copy.                                                                                                                                                                                                                                                                                                   |
| 2026-12-12 | **Access grants by user** — one expandable row per user with all credentials; names/email from the directory + Supabase Auth profile; no raw account UUIDs.                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-12 | **Management UX** — Hub/People/Access tabs stick under the app header; each card has a + that opens its create form inline (departments, teams, positions, staff, employments, assignments).                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-12 | **0024 applied** — forms schema + RLS hosted after direct backup; verified; tenant-scope create fix.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-12 | **Forms Slice 3** — PWA register/detail/print, public `/f/[token]` fill page, share/approve/void actions; local SSR + browser + proxy checks; still not applied to hosted.                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-12 | **Forms Slice 2** — service + internal/public API + web public proxy; 18/18 disposable, 8 unit, typecheck/build green; still not applied to hosted.                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-12-12 | **Forms Slice 1** — `0024` schema + `024` RLS + five Phase 1 templates + Prisma + disposable 10/10; not applied to hosted.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-12 | **Test data reset + forms direction** — 76 D Sams test transactions purged (backup + master/audit preserved); forms capability spec `BOMI-FORMS-CAPABILITY-SPEC-001.md` (BOMI root, public expiring links, Phase 1 PO/GRN/invoice/voucher/petty cash).                                                                                                                                                                                                                                                                                            |
| 2026-12-12 | **Invitations + 0023** — invite redirect/acceptance + set-password flow, public registration removed, operator login gated; `0023` applied hosted (pre-backup + reconcile).                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-12 | **Deploy + preflight** — commit `9484915` pushed; Vercel status success; `pnpm mvp:standard-deploy-preflight` **PASS** → 6.33 evidence. Authenticated forms still need D Sams creds (6.34) or MR 6.23.                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-12 | **Access integrity remediation** — 34 unaudited grants audited/reissued, 20 non-member grants revoked, 0 self-owned/duplicates; operator tenant admin reduced to least privilege; F2 membership now via `provision_tenant_login_membership`. Evidence: [access integrity](./BOMI-M6-ACCESS-INTEGRITY-REMEDIATION-001.md). Preflight blocked on deploy (6.33 remains open).                                                                                                                                                                        |

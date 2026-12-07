# BOMI — Post–IMPL-017 Completion Audit 001

**Date:** 7 December 2026.  
**Type:** Evidence-backed programme audit (read-only).  
**Companion roadmap:** `docs/architecture/BOMI-COMPLETION-ROADMAP-001.md`.  
**Supersedes for IMPL-017 status:** `docs/architecture/BOMI-COMPREHENSIVE-IMPLEMENTATION-AND-ROADMAP-AUDIT-001.md` (package acceptance section only — that audit remains historical for 7 Dec earlier session).

---

## 0. Audit snapshot

| Item | Value |
| ---- | ----- |
| **Branch** | `main` |
| **HEAD** | `4e876132b3945bd5bb64caffd395c9c49253f6c6` (`docs(impl-017): explain session 401 as expired test JWT`) |
| **Working tree** | **STEP-01:** documentation-only commit prepared 8 Dec 2026 (C-18, registers, audit, roadmap, consolidated plan). Push not performed without owner authorisation. |
| **`origin/main`** | At `4e87613` until STEP-01 push; local commit advances HEAD with governance docs only. |
| **Migrations in repo** | `database/migrations/0001`–`0016` (16 files) |
| **Nest controllers** | 11 (`apps/server/src/api/*.controller.ts`) — verified by glob |
| **PWA app routes** | 14 `page.tsx` under `apps/web/src/app/(app)/` — onboarding, management, finance, procurement, inventory, assets, F&B, workflow, evidence |
| **Production PWA** | https://bomi-murex.vercel.app — deploy `dpl_3y1Gc6HMMKSra9QEkXGFTwG4cYow`, commit `4e87613` (§12.7 reconciliation) |
| **Render API** | https://bomi-gtxf.onrender.com — referenced in WP05 / hosted assurance |
| **Hosted DB** | Supabase project `wadhuazwjgyvdcfceunu` — migrations/onboarding evidence in IMPL-017 hosted docs |

---

## 1. Evidence classification key

| Class | Meaning |
| ----- | ------- |
| **A** | Implemented and owner-accepted |
| **T** | Implemented / verified technically, not package-accepted |
| **P** | Implemented partially |
| **D** | Designed or documented, not implemented |
| **N** | Not started |
| **F** | Deferred by explicit decision |
| **B** | Blocked by dependency |
| **R** | Open residual / known defect |
| **NA** | Not applicable to current baseline |

---

## 2. Authoritative baseline (registers)

| Register | Path | Role in this audit |
| -------- | ---- | ------------------ |
| Phases P00–P21 | `docs/implementation/phase-register.md` | Planning approval only — ends at P21 |
| Approvals | `docs/implementation/approval-register.md` | IMPL-001–016 accepted; IMPL-017 WP02–04 + **workspace C-18** |
| Implementation | `docs/implementation/implementation-register.md` | Package sequence; **IMPL-017 OWNER-ACCEPTED (C-18)** in workspace |
| Deferred / residuals / gates | `docs/implementation/deferred-scope-register.md` | **Authoritative** for open product deferrals, RES, R9, gates |
| Structure | `docs/implementation/BOMI-IMPL-STRUCTURE-ARRANGEMENT-001.md` | Industry order; D Sams = gate not package |

**Conflict note:** `BOMI-COMPREHENSIVE-IMPLEMENTATION-AND-ROADMAP-AUDIT-001.md` states IMPL-017 package **not accepted** — **superseded** by owner **C-18** directive and `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md` (workspace). Remote git has not yet caught up (§0).

---

## 3. P00–P21 reconciliation (outcomes vs delivery)

| Phase | Intended outcome (summary) | Delivery class | Evidence |
| ----- | -------------------------- | -------------- | -------- |
| **P00–P01** | Constitution, institutional blueprint | **A** | Phase register **Completed** |
| **P02–P08, P11–P21** | Planning specifications approved | **A** (planning) | `approval-register.md`, phase register |
| **P09 Hospitality** | Industry blueprint + product | **P** / **F** | `IMPL-012` **A** (DB R1); `P09-HOSP-EXT` **F** (`deferred-scope-register.md`) |
| **P10 Construction** | Industry blueprint + product | **P** / **F** | `IMPL-013` **A** (C1–C3); **C4–C12** **F** |
| **P11 F&B** | Industry blueprint + product | **P** / **F** | `IMPL-009` **A** (DB); `IMPL-015/016` **A** (APIs/PWA shells); `P11-FB-OPS-UI` **F** |
| **P12 Reporting/AI** | Intelligence specs | **P** / **F** | `IMPL-010/011` **A** (DB); AI runtime **F** |
| **P16 UX/PWA** | Operational interfaces | **P** | `IMPL-016` **A**; offline/WCAG perf targets **F**/partial |
| **P18 APIs** | HTTP/integration | **P** | `IMPL-014` WP02–03 **A**; core domains exposed; industry HTTP partial |
| **P20 Roadmap** | Stage order | **P** | Stages 1–7 **kernel** largely **A** in DB; Stage 7 multi-client **F** |
| **P21 QA** | Engineering quality | **P** | Jest/isolation/Playwright (mock/hosted slices); mac13 Playwright **R** |

No **P22** — preserved per phase register.

---

## 4. IMPL-001–017 package matrix

| Package | Intended outcome | Acceptance | Implementation (verified) | Verification | Limitations | Remaining work destination |
| ------- | ---------------- | ---------- | --------------------------- | ------------ | ----------- | -------------------------- |
| **001** | Engineering foundation | **A** | Monorepo, CI, isolation harness | VG1 evidence | Hosted CI exception | CI re-run on push (IMPL002-EX) |
| **002** | Identity, DB session, JWT | **A** | `verify-supabase-jwt.ts`, roles, RLS session | Jest, isolation | HS256 only; RES-1; exceptions #1–5 | STEP-05 ADR-004; RES-1 managed |
| **003** | Organisation, permissions, grants | **A** | `0002`, grants, limits table | Isolation | `authority_limits` **not_enforced** | STEP-09 |
| **004** | Workforce | **A** | `0004`, workforce module, HTTP workforce | Acceptance review | HTTP via IMPL-014 | — |
| **005** | Workflow / SoD | **A** | `0005`, workflow module | Acceptance review | — | — |
| **006** | Evidence / audit metadata | **A** | `0003`, evidence module | Acceptance review | No R2 bytes (RES-2) | STEP-04 |
| **007** | Finance | **A** | `0007`, finance functions | Acceptance review | RES-3 posting flag | Inherited |
| **008** | Procurement, inventory, assets | **A** | `0008` | Acceptance review | RES-4 | — |
| **009** | F&B DB core | **A** | `0009` | Acceptance review | RES-5; ops UI **F** | STEP-10 |
| **010** | Reporting / assurance | **A** | `0010` | Acceptance review | RES-6 | — |
| **011** | AI storage / proposals | **A** | `0011` | Acceptance review | RES-7; no runtime | STEP-13 |
| **012** | Hospitality DB R1 | **A** | `0012` | F1 remediation docs | RES-8; H2–H10 **F** | STEP-11 |
| **013** | Construction C1–C3 | **A** | `0013` | P10 C1–C3 scope | C4–C12 **F**; R9 platform | STEP-12 |
| **014** | R9 hardening + auth + core API | **A** (WP01 partial) | `0014`, controllers org/workforce/workflow/evidence/audit/auth | WP acceptance | **R9 OPEN**; no R2/workers | STEP-02, STEP-04–07 |
| **015** | Business-control + F&B POST APIs | **A** | `business-control.controller.ts`, `food-and-beverage.controller.ts` | Test results doc | Not full P11/PWA | STEP-10 |
| **016** | Operational PWA + read APIs | **A** | `apps/web` workspaces, `operational-read.controller.ts` | Test results | No offline; shell auth P1-003 | STEP-05, STEP-14 |
| **017** | Onboarding Stage 1 | **A (C-18)** | `0015`–`0016`, onboarding API/PWA, tenant-wide UI fix | WP01–04 + §12.7 browser E2E | P1-001, P1-003, Playwright mac13 | STEP-05; residuals unchanged |

**IMPL-018+:** **N** — no registered definitions (`grep` docs; audit-001 §6).

Historical WP acceptances for IMPL-017 **preserved**; C-18 does not reopen WP01–04 text.

---

## 5. Capability inventory (21 areas)

| # | Area | Intended capability | State | Missing work (summary) | Primary refs | Blocks pilot? |
| - | ---- | ------------------- | ----- | ---------------------- | ------------ | ------------- |
| 1 | Platform foundation | Monorepo, contracts, validation, design system | **A** | CI on origin freshness | IMPL-001 | No |
| 2 | Auth / sessions / isolation | JWT, tenant session, RLS | **P** | Supabase Auth UX (P1-001); JWKS decision | IMPL-002, STEP-05 | Pilot UX |
| 3 | Org / permissions / limits | Hierarchy, grants, exact-node | **A** / **R** | Limit **enforcement** | IMPL-003, CTRL-LIMITS | Prod approvals |
| 4 | Workforce | HR structure, assignments | **A** (domain) | Full PWA ops (partial) | IMPL-004, 016 | Partial |
| 5 | Workflow | Tasks, decisions, escalation | **A** (domain) | Deeper PWA automation | IMPL-005 | Partial |
| 6 | Evidence | Metadata, annotations, grants | **P** | **R2 bytes**, retention drill | IMPL-006, STEP-04 | **Yes** (DSAMS) |
| 7 | Audit | Append-only audit events | **A** (domain) | — | IMPL-006 | No |
| 8 | Business controls | Cross-module control plane | **P** | UI + remaining POST coverage | IMPL-015, 016 | Partial |
| 9 | Finance | Journals, invoices | **A** (domain/SQL) | Operational UI depth | IMPL-007, 015 | Partial |
| 10 | Procurement / inventory / assets | Supply chain SQL | **A** (domain) | Operational UI depth | IMPL-008, 015 | Partial |
| 11 | F&B operations | Production, sales, settlement | **P** | `P11-FB-OPS-UI` | IMPL-009, deferred §1.C | **Yes** (DSAMS) |
| 12 | Hospitality operations | Reservations, housekeeping, etc. | **P** | `P09-HOSP-EXT` | IMPL-012 | Later clients |
| 13 | Construction | Project control C1–C12 | **P** | C4–C12 deferred | IMPL-013, P10 table | Later |
| 14 | Reporting / dashboards | Operational assurance views | **A** (DB) / **P** (HTTP/UI) | Dashboard PWA depth | IMPL-010 | Partial |
| 15 | AI intelligence | Runtime + config UI | **P** | Provider adapters | IMPL-011, STEP-13 | No (initial) |
| 16 | Integrations / notifications / jobs | Email, queues, webhooks | **D** / **F** | Resend unset; pgmq inactive | ADR-008/009, STEP-07 | Async features |
| 17 | Web / PWA | Operator workspaces | **P** | Auth productization; a11y/perf gates | IMPL-016, 017 | Pilot UX |
| 18 | Offline sync | Field offline capture | **N** / **F** | No service worker | WP05 P2-003, STEP-14 | Construction C6 |
| 19 | Deploy / monitor / support | Staging, prod, alerts | **P** | GATE-STAGING open; monitoring pending | deferred §3–4, STEP-03–08 | **Yes** |
| 20 | Backup / BC | RPO/RTO, restore | **F** | Drill + PITR decision | ADR-013, STEP-08 | **Yes** (PROD) |
| 21 | Pilot / training / acceptance | D Sams parallel run | **F** | GATE-DSAMS checklist | DEC-006, STEP-15 | Gate itself |

---

## 6. Open residuals and risks (reassessment)

| Item | Type | Affects core platform? | Blocks next task? | Blocks DSAMS/PROD? | Smallest resolution | Verification | Approver |
| ---- | ---- | ---------------------- | ----------------- | ------------------ | ------------------- | ------------ | -------- |
| **R9** | Security / platform **R** | **Yes** (external DB) | **Yes** (STEP-02) | Staging confidence | Hosted 9-criteria verification post-`0014` | Evidence doc + pooler role check | Owner |
| **RES-1–8** | Inherited boundaries **R** | Mitigated via `bomi_app` | No for next STEP | PROD discipline | Credential isolation; document break-glass | Ongoing ops | Owner |
| **R2/RES-2** | Evidence bytes **R** | **Yes** for evidence proof | After STEP-03 | **DSAMS, PROD** | STEP-04 R2 lifecycle | Round-trip checksum | Owner |
| **CTRL-LIMITS** | Policy **R** | **Yes** for financial controls | No until activation | PROD approvals | STEP-09 spec; activation separate | Spec + tests if enabled | Owner |
| **P1-001** | Operational limitation | Pilot UX | No for STEP-02 | DSAMS usability | STEP-05 auth productization | Staging login E2E | Owner |
| **P1-003** | Hygiene **R** | Low (proxy 401) | No | Optional | Middleware optional in STEP-05 | Security review | Owner |
| **Playwright mac13** | Test env **R** | No | No | No | CI runner or documented constraint | Playwright PASS on supported OS | Engineering |
| **HS256 / hosted JWT** | Config **R** | **Yes** | STEP-03 ADR-004 | Supabase key rotation | Document mint/runbook; ADR decision | Session assurance | Owner |
| **Workers / monitoring** | Deferred **F** | Ops maturity | STEP-06–07 | PROD scale | ADR decisions + wiring | Integration tests | Owner |
| **Offline SW** | Deferred **F** | No (unless C6) | STEP-14 | Field construction | SW + sync design | Playwright offline | Owner |

All residuals remain **open** in registers until closure evidence exists — **C-18 did not close them** (`BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md`).

---

## 7. Dependency order (summary)

1. **Governance** — roadmap + C-18 on `main` (STEP-01).  
2. **Security integrity on hosted DB** — R9 (STEP-02).  
3. **Staging gate decisions & synthetic staging** (STEP-03).  
4. **Evidence bytes (R2)** + **auth UX** in parallel after STEP-03 (STEP-04, STEP-05).  
5. **Observability, workers, backup** (STEP-06–08).  
6. **Authority limits spec** (STEP-09) — parallel, activates only by decision.  
7. **Industry operational surfaces** — F&B before Hospitality priority per P20 (STEP-10–11).  
8. **Construction C4–C12** programme (STEP-12).  
9. **AI runtime** (STEP-13).  
10. **Offline** (STEP-14) — where required.  
11. **GATE-DSAMS** then **GATE-PROD** (STEP-15–16).

Accepted IMPL packages are **not** reopened; remaining work maps to STEPs above.

---

## 8. End-state definition (approved baseline)

| End-state layer | Required for “approved BOMI outcome” | Met today? |
| --------------- | ------------------------------------- | ---------- |
| **Core platform kernel** | Multi-tenant modular monolith DB + server domains IMPL-001–013 | **Largely yes** (accepted) |
| **Operational HTTP + PWA slice** | Auth, core APIs, business POST, read PWA, onboarding | **Partially** (014–017 accepted; gaps §5) |
| **Industry operational completeness** | P11/P09/P10 product surfaces | **No** — deferred slices |
| **Security / integrity** | R9 closed or bounded; RES managed; limits policy | **No** |
| **Deployment readiness** | Staging, monitoring, backup, R2 | **No** |
| **Pilot** | GATE-DSAMS | **No** |
| **Production** | GATE-PROD / DEC-023 | **No** |

**Production-readiness certification** is explicitly **not** claimed by IMPL-017 **C-18** or this audit.

**D Sams:** deployment gate only — **Gate A/B boundaries preserved**; STEP-15 requires separate owner deployment approval.

---

## 9. Code / architecture spot checks (verified)

| Claim | Verification | Class |
| ----- | ------------ | ----- |
| Onboarding HTTP | `onboarding.controller.ts` present | **A** (package) |
| No dedicated Hospitality/Construction controllers | Only `operational-read.controller.ts` references — no `hospitality.controller.ts` | **P** |
| Migrations through 0016 | 16 SQL files on disk | **T** (hosted apply per IMPL-017 evidence) |
| `authority_limits` not enforced | `tenant-isolation.mjs` asserts `not_enforced` | **R** |
| Service worker | WP05: `sw.js` 404 | **N** / **F** |
| Tenant-wide onboarding UI | §12.7 reconciliation browser PASS | **T** (prod verify; package **A**) |
| Unauthenticated API proxy | WP05/§12.7: **401** | **T** |

---

## 10. Register reconciliation **proposals** (owner review — not applied in git by this audit)

### 10.1 `approval-register.md`

| Row | Proposed change | Evidence |
| --- | --------------- | -------- |
| BOMI-IMPL-017 package | Set **OWNER-ACCEPTED (C-18)** 7 Dec 2026 | `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md` |
| BOMI-IMPL-017 WP05 | Clarify **evidence recorded** (not Stage 1 WP) | WP05 docs; no WP05 owner acceptance row required |
| Remove stale “PACKAGE NOT ACCEPTED” | Replace with C-18 row | Workspace register edits |

### 10.2 `implementation-register.md`

| Location | Proposed change | Evidence |
| -------- | --------------- | -------- |
| Execution pointer | IMPL-017 **OWNER-ACCEPTED (C-18)** | C-18 record |
| Package table row 017 | Status → **OWNER-ACCEPTED** | §4 matrix |
| Review table | IMPL-017 → **Accepted** | Programme progression |
| Narrative §IMPL-017 | Package accepted; residuals open | C-18 limitations list |

### 10.3 `deferred-scope-register.md`

| Proposed change | Evidence |
| --------------- | -------- |
| **No feature completions claimed** from C-18 | C-18 acceptance text |
| Update §3 item 1 to reference **COMPLETION-ROADMAP-001** instead of “confirm IMPL-014 scope only” | Programme post-014–017 |
| Add footnote: **PLAT-BIZ-API-PWA** partially delivered by 015+016+017 | Package matrix |

### 10.4 `phase-register.md`

| Proposed change | Evidence |
| --------------- | -------- |
| **Optional factual footnote only** — link P16/P18 operationalisation to IMPL-014–017 | No P22; no phase renumber |

### 10.5 `BOMI-IMPL-017-FINAL-SCOPE-RECONCILIATION-001.md`

| Proposed change | Evidence |
| --------------- | -------- |
| Already updated in workspace for C-18 §12.8 | Align with git when STEP-01 commits |

**Historical WP01–WP04 acceptance files:** **no edits proposed.**

---

## 11. Conflicts and authority

| Conflict | Resolution |
| -------- | ------------ |
| Comprehensive audit vs C-18 | **C-18 owner directive + C18-OWNER-ACCEPTANCE-001** supersedes package-not-accepted wording |
| Closure consolidated “NOT ACCEPTED” footer | **Historical matrix preserved**; current-status note added in workspace |
| `origin/main` missing C-18 file | **STEP-01** treats as governance gap |
| Free-tier vs staging gate docs | **Hosted evidence** on `wadhuazwjgyvdcfceunu` is **verification** — **GATE-STAGING** / **GATE-PROD** still govern client data (`deferred-scope-register.md` §4) |

---

## 12. Recommended next coordination (cross-reference)

See **NEXT TASK: STEP-01** in `BOMI-COMPLETION-ROADMAP-001.md` (programme governance closure). **STEP-02** (hosted **R9** verification) is the first technical implementation-package candidate after STEP-01.

---

## Stop

Audit complete. Await owner review. **No implementation authorised.**
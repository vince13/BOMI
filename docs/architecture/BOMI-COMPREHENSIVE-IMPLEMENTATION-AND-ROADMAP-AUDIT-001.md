# BOMI — Comprehensive Implementation and Roadmap Audit 001

**Date:** 7 December 2026.  
**Type:** Read-only planning, architecture, implementation, and readiness assessment.  
**Authority:** Historical snapshot from 7 December 2026 session. **IMPL-017 package acceptance and post–IMPL-017 programme baseline are superseded** by owner **C-18** acceptance (`docs/implementation/BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md`) and `docs/architecture/BOMI-POST-IMPL-017-COMPLETION-AUDIT-001.md` / `docs/architecture/BOMI-COMPLETION-ROADMAP-001.md` (8 December 2026 governance). Retain this document for earlier gap inventory only; do not treat §IMPL-017 “not accepted” as current.

---

## 1. Executive assessment

BOMI is a **modular-monolith platform** whose **database and domain kernel (migrations `0001`–`0016`, RLS, server application services, Nest HTTP layer, and operational PWA)** are substantially built. **Owner acceptance** covers **IMPL-001–016** (with documented exceptions/residuals) and **IMPL-017 WP01–WP04 only**. **IMPL-017 as a package is not owner-accepted.** **IMPL-018, IMPL-019, IMPL-020, and IMPL-021 have no registered definitions** in the repository.

**Update (8 December 2026):** **IMPL-017 is OWNER-ACCEPTED (C-18).** Remaining programme work is mapped in `docs/architecture/BOMI-CONSOLIDATED-EXECUTION-PLAN-001.md` without reopening accepted packages.

**P00–P21** remain the planning baseline (`docs/implementation/phase-register.md`). Full P-specification texts live primarily in **`docs/project-history/source/`** (PDF); the repo holds **registers, scopes, and traceability**, not a complete duplicate of every P-document body.

**Platform operationalisation** has progressed beyond the Dec 4 reconciliation snapshot: HTTP APIs (`IMPL-014`–`015`), operational PWA (`IMPL-016`), onboarding (`IMPL-017`), **hosted Supabase Free staging** (`wadhuazwjgyvdcfceunu`, head `ONBOARDING_THROUGH_0016`), **Render API**, and **Vercel Production PWA** are **live for staging-style verification**. That is **not** the same as **D Sams pilot readiness** or **production business go-live** (`GATE-DSAMS`, `GATE-PROD`, `DEC-023`).

**Readiness candidacy:**

| Layer | Assessment |
| ----- | ----------- |
| SQL/RLS domain kernel (local + disposable verification) | **STRONG** — accepted packages + extensive `tenant-isolation.mjs` / Jest |
| R9 / RES-1–8 / `authority_limits` | **OPEN** — explicitly not closed by any acceptance |
| Runtime HTTP + hosted DB pool | **PARTIALLY VERIFIED** — Render + `bomi_login` + A2–A7 **PASS** (Dec 7) |
| End-user product (auth UX, offline, R2 bytes, workers, monitoring) | **NOT IMPLEMENTED** or **DEFERRED** |
| IMPL-017 package closure | **BLOCKED** on owner package decision + WP05/PWA gaps reconciled against scope |

**Overall:** BOMI has moved from “foundation only” (early reconciliation) to **“integrated staging stack with accepted domain depth and incomplete platform/product gates.”** Completion should follow **registered package sequence**, not absorb **IMPL-018–021** (undefined) or **deferred register** capabilities into IMPL-017 without owner scope change.

---

## 2. Authoritative documentation hierarchy

Precedence when documents conflict (highest first for **implementation status**):

| Rank | Artefact | Authority | Notes |
| ---- | -------- | --------- | ----- |
| 1 | Owner acceptance rows | **OWNER-ACCEPTED** | `docs/implementation/approval-register.md` |
| 2 | Package implementation records | **OWNER-ACCEPTED** or **REGISTERED** | `docs/implementation/BOMI-IMPL-*.md` |
| 3 | Approved scope gates | **OWNER-APPROVED SCOPE** | `*-SCOPE.md`, `BOMI-REUSABLE-BUSINESS-ONBOARDING-STAGE-1-SCOPE-001.md` |
| 4 | Implementation register | **EXECUTION POINTER** | `docs/implementation/implementation-register.md` (may lag individual evidence) |
| 5 | Deferred / residual register | **OPEN TRACKING** | `docs/implementation/deferred-scope-register.md` §1–4 |
| 6 | Verification / evidence (dated) | **EVIDENCE** | WP05, hosted execution, production PWA verification |
| 7 | Reconciliation / audit / closure reviews | **HISTORICAL / PLANNING** | May be superseded by later evidence — check date |
| 8 | Agent proposals | **NOT APPROVED** until owner row | e.g. `BOMI-IMPL-017-WP05-HOSTED-APPLICATION-DEPLOYMENT-PROPOSAL-001.md` (execution superseded by owner “proceed”) |
| 9 | `BOMI-MASTER-ROADMAP-RECONCILIATION-001.md` | **NOT ADOPTED** | Investigation only |
| 10 | `zFunctional Specification and Future Engineering Instructions.txt` | **NOT AUTHORISED** | Future vision; not IMPL-001–017 |

**Known record conflicts (not resolved by this audit):**

| Conflict | Evidence |
| -------- | -------- |
| `implementation-register.md` execution table vs package table for **IMPL-015** | Table row once said “not accepted”; package row **ACCEPTED** — **approval-register.md** row is **ACCEPTED** (5 Dec 2026) — treat **ACCEPTED** |
| `BOMI-REPOSITORY-RECONCILIATION-REPORT-002.md` (4 Dec) vs current `app.module.ts` | Report says Health-only; codebase mounts **11 API controllers** — report **stale** for HTTP |
| `BOMI-IMPL-017-HOSTED-EXECUTION-EVIDENCE-001.md` §3 C-16 vs `BOMI-IMPL-017-WP05-HOSTED-ASSURANCE-EVIDENCE-001.md` + production verification | Execution doc **PARTIAL** (pre-deploy); later evidence **A2–A7 PASS** — use **latest dated evidence** for assurance |
| `approval-register.md` WP05 “IN PROGRESS” vs A2–A7 PASS | Register may lag; assurance evidence **PASS** (7 Dec 2026) |

**P00–P21 primary texts:** `docs/implementation/phase-register.md` (index); detailed stage order quoted in `docs/implementation/BOMI-MASTER-ROADMAP-RECONCILIATION-001.md` from `docs/project-history/source/3. P16b EXT to P21 plus master prompt - Nwosu - Management Services Platform.pdf`. **Not all P00–P21 bodies are checked into repo as standalone markdown.**

---

## 3. P00–P21 status register

Legend: **OWNER-ACCEPTED** (planning approved) | **IMPLEMENTED** (code/SQL exists per register) | **DEFERRED** | **NOT IN REPO** (spec body) | **UNVERIFIED** (no independent live proof).

| ID | Name (phase-register) | Purpose (summary) | P20 stage / role | IMPL mapping (register traceability) | Implementation status | Acceptance | Outstanding |
| -- | --------------------- | ----------------- | ---------------- | ------------------------------------ | --------------------- | ---------- | ----------- |
| P00 | Constitution | Client-owned business, delegated authority | Foundational | — | **DOCUMENTED** `docs/constitution/` | Baseline | — |
| P01 | Institutional blueprint | Management institution model | Foundational | — | **HISTORICAL** project-history | Completed (register) | — |
| P02 | Commercial framework | Fee vs client spend | — | IMPL-007 commercial boundary | **IMPLEMENTED** (finance) | Approved 29 Nov | — |
| P03 | Universal methodology | Shared workflow method | Stage 2 | IMPL-005 | **IMPLEMENTED** | Approved | SoD residual boundaries |
| P04 | Universal core | Four layers architecture | Stage 1+ | IMPL-001–003 | **IMPLEMENTED** (core tables) | Accepted baseline | HTTP/PWA operationalisation partial |
| P05 | Organisation & workforce | Hierarchy + people | Stage 1–2 | IMPL-003, IMPL-004 | **IMPLEMENTED** | Approved / accepted | Org HTTP + PWA reads |
| P06 | Workflow & control | Tasks, approvals | Stage 2 | IMPL-005 | **IMPLEMENTED** | Approved / accepted | `authority_limits` not enforced |
| P07 | Financial integrity | Ledger, no second book | Stage 3 | IMPL-007, IMPL-008 | **IMPLEMENTED** | Approved / accepted | RES-3–5 |
| P08 | Evidence, audit, assurance | Distinct record types | Stage 1–2, 5 | IMPL-006, IMPL-010 | **IMPLEMENTED** (metadata) | Approved / accepted | RES-2, no live R2 |
| P09 | Hospitality | Accommodation core | Stage 7 | IMPL-012 | **IMPLEMENTED** (DB + app svc) | Accepted 2 Dec | P09 H2–H10 **DEFERRED** |
| P10 | Construction | Project/site control | Stage 7 | IMPL-013 R1 | **IMPLEMENTED** C1–C3 | Accepted 4 Dec | **C4–C12 DEFERRED** |
| P11 | Food & Beverage | F&B module | Stage 4 | IMPL-009, IMPL-015 APIs | **IMPLEMENTED** DB + APIs | Accepted | Full P11 ops UI **DEFERRED** |
| P12 | Reporting & AI spec | Reports + AI rules | Stage 5–6 | IMPL-010, IMPL-011 | **IMPLEMENTED** (storage) | Approved / accepted | AI runtime **DEFERRED** |
| P13 | Security & governance | RLS, backend enforcement | Continuous | IMPL-002, 014 WP01 | **PARTIAL** | Approved | **R9 OPEN**, RES-1–8 |
| P14 | System architecture | Modular monolith | — | IMPL-001, 014 | **IMPLEMENTED** structure | Approved | — |
| P15 | PRD | Product across modules | — | Product README | **PARTIAL** | Approved | Many capabilities deferred |
| P16 | UX/UI PWA | Installable ops UI | Stages 2–4+ | IMPL-016, 017 WP03 | **PARTIAL** | Approved | Offline, SW, full WCAG perf gates |
| P17 | Database | RLS relational model | — | IMPL-001–017 migrations | **IMPLEMENTED** `0001`–`0016` | Approved | Hosted R9 verification incomplete |
| P18 | API & integrations | Versioned HTTP | — | IMPL-014–016, 017 WP02 | **PARTIAL** | Approved | No live external adapters |
| P19 | Repository layout | Monorepo | Stage 0 | IMPL-001 | **VERIFIED** | Approved | Git baseline vs acceptance commits (see §7) |
| P20 | Roadmap & stack | Stages 0–7 sequence | — | implementation-register | **APPROVED** | Revised 29 Nov directive | Stage 7 multi-client **PARTIAL** |
| P21 | Engineering & QA | Milestones, gates | — | Per-IMPL verification | **PARTIAL** | Approved | M6–M9 not fully live-verified |

**Dependency structure (intended):** P20 stages 0→1 (tenant/org/identity/evidence) → 2 (workforce/workflow) → 3 (finance/procurement/inventory) → 4 (F&B) → 5 (reporting) → 6 (AI) → 7 (Hospitality + Construction). **DEC-024** adds concurrent **design** of three industries with **sequential build** (`implementation-register.md`).

**Rough P20 stage completion (honest, not % marketing):**

| Stage | Status |
| ----- | ------ |
| 0 Engineering foundation | **OWNER-ACCEPTED** (IMPL-001) |
| 1 Multi-tenant platform | **IMPLEMENTED**; live auth is **staging JWT**, not full Supabase Auth UX |
| 2 Universal management core | **IMPLEMENTED** DB + HTTP reads/writes partial via PWA |
| 3 Finance / procurement / inventory | **IMPLEMENTED** DB; operational APIs **ACCEPTED** (015); UI connected where permitted |
| 4 F&B | **IMPLEMENTED** DB + POST APIs; full P11 UI/deployment **DEFERRED** |
| 5 Reporting / assurance | **IMPLEMENTED** DB; runtime reporting UI partial |
| 6 AI | **IMPLEMENTED** DB storage only; provider runtime **DEFERRED** |
| 7 Hospitality + Construction | **DB Release 1 accepted**; HTTP industry expansion + multi-client config **DEFERRED** |

---

## 4. IMPL-001–017 historical audit

Status vocabulary: **OWNER-ACCEPTED** | **OWNER-ACCEPTED (WP only)** | **REGISTERED NOT ACCEPTED** | **DEFERRED INSIDE SCOPE**.

| Package | Objective (short) | Delivered (evidence paths) | Verification | Hosted / PWA | Owner acceptance |
| ------- | ----------------- | -------------------------- | ------------ | ------------ | ---------------- |
| **001** | Engineering foundation | `apps/`, `packages/`, `database/0001`, CI | Local/disposable | N/A | **OWNER-ACCEPTED** (CI exception) |
| **002** | Identity & DB session | `verify-supabase-jwt`, `authorised-session`, roles | Jest, isolation | HS256; **no Supabase Auth UI** | **OWNER-ACCEPTED** (exceptions #1–5) |
| **003** | Organisation & permissions | `0002`, `002_*_rls`, organisation module | Isolation, acceptance review | — | **OWNER-ACCEPTED** (4 conditions) |
| **004** | Workforce | `0004`, workforce module | Acceptance review | HTTP `workforce.controller.ts` | **OWNER-ACCEPTED** |
| **005** | Workflow & SoD | `0005`, workflow module | Acceptance review | HTTP `workflow.controller.ts` | **OWNER-ACCEPTED** |
| **006** | Evidence & audit | `0003`, evidence module | Acceptance review | Metadata HTTP; no live R2 | **OWNER-ACCEPTED** |
| **007** | Finance | `0007`, finance module | Acceptance review | Business-control POST | **OWNER-ACCEPTED** |
| **008** | Procurement, inventory, assets | `0008`, procurement module | Acceptance review | Business-control POST | **OWNER-ACCEPTED** |
| **009** | F&B module | `0009`, `food-and-beverage` module | Acceptance review | F&B POST APIs (015) | **OWNER-ACCEPTED** |
| **010** | Reporting & assurance | `0010`, reporting module | Acceptance review | Operational reads | **OWNER-ACCEPTED** (6 residuals) |
| **011** | AI storage & citations | `0011`, ai module | Acceptance review | No provider calls | **OWNER-ACCEPTED** (7 residuals) |
| **012** | Hospitality DB core | `0012`, hospitality module | Isolation + acceptance | No hospitality HTTP screens | **OWNER-ACCEPTED & CLOSED** |
| **013** | Construction R1 (P10 C1–C3) | `0013`, construction module | Isolation + acceptance | C4–C12 deferred | **OWNER-ACCEPTED** |
| **014** | R9 + Core HTTP auth/API | `0014`, `014_*`, auth/org/workforce/workflow/evidence/audit controllers | WP01 partial; WP02–03 accepted | Disposable + partial R9 | **ACCEPTED WITH WP01 SECURITY EXCEPTION**; **R9 OPEN** |
| **015** | Business-control + F&B POST APIs | `business-control.controller.ts`, `food-and-beverage.controller.ts`, validation | `BOMI-IMPL-015-TEST-RESULTS.md` | — | **OWNER-ACCEPTED** |
| **016** | Operational PWA + read APIs | `apps/web/(app)/*`, `operational-read.controller.ts`, proxy | Playwright operational specs | Deployed Vercel; manual JWT login | **OWNER-ACCEPTED** |
| **017** | Onboarding Stage 1 | `0015`–`0016`, `onboarding.controller.ts`, PWA onboarding routes | WP04 orchestrator; disposable matrices | WP05 A2–A7 **PASS**; production PWA **NOT READY** | **WP01–WP04 OWNER-ACCEPTED**; **PACKAGE NOT ACCEPTED** |

**Git note:** `approval-register.md` cites accepted **HEAD** `d9ff3cca` for early packages with **uncommitted** IMPL-012/013 work in reconciliation-002; current **`git log -1`**: `36dc3d5` (“017 with supabse connection- Render”). **Audit does not reconcile every file’s commit attribution** — owner should treat **acceptance records + current tree** as the review set.

---

## 5. IMPL-017 detailed completion assessment

### 5.1 Approved scope (unchanged)

`docs/implementation/BOMI-REUSABLE-BUSINESS-ONBOARDING-STAGE-1-SCOPE-001.md` — WP01→WP04 only; no activation, no authority_limits, no R9 closure, no D Sams, no offline, no live R2 proof.

### 5.2 Work package state (owner records preserved)

| WP | Status | Evidence |
| -- | ------ | -------- |
| WP01 | **OWNER-ACCEPTED** | `BOMI-IMPL-017-WP01.md` |
| WP02 | **OWNER-ACCEPTED** | `BOMI-IMPL-017-WP02-OWNER-ACCEPTANCE-001.md`, final verification 001 |
| WP03 | **OWNER-ACCEPTED** | `BOMI-IMPL-017-WP03-OWNER-ACCEPTANCE-001.md` (Playwright **mock API**) |
| WP04 | **OWNER-ACCEPTED** | `BOMI-IMPL-017-WP04-OWNER-ACCEPTANCE-001.md`, `npm run test:onboarding-wp04` |
| WP05 | **EXECUTED (not a registered WP in Stage 1 §10)** | Owner proceed directive; hosting + assurance evidence |

### 5.3 Package closure matrix (consolidated)

`BOMI-IMPL-017-PACKAGE-CLOSURE-CONSOLIDATED-001.md`: **NOT ACCEPTANCE-READY**. **C-18** package acceptance **NOT RECORDED**. **C-16** was **PARTIAL** at consolidation time; **updated evidence:**

| Criterion | Current assessment |
| --------- | ------------------ |
| Disposable WP01–04 | **PASS** (unchanged) |
| Hosted migrations `0015`–`0016` | **PASS** (`ONBOARDING_THROUGH_0016`) |
| A2–A7 direct API | **PASS** (`hosted-assurance-a2-a7.mjs`, 7 Dec 2026) |
| Production PWA E2E | **NOT READY** (`BOMI-IMPL-017-WP05-PRODUCTION-PWA-VERIFICATION-001.md`) |
| Package owner sign-off | **BLOCKED** |

### 5.4 Can IMPL-017 complete without IMPL-018–021?

**Yes, in principle** — Stage 1 scope is bounded. **No IMPL-018+ definition exists.** Remaining IMPL-017 work is **closure evidence + owner decision (C-18)** and **targeted defects** within WP03/WP05 boundary (see §13). **Do not** import Supabase Auth UI, offline sync, or D Sams gates into package acceptance without a **new scope gate**.

### 5.5 Platform residuals (explicitly not IMPL-017 closure)

**R9**, **RES-1–8**, **R2/RES-2**, **`authority_limits.enforcement = not_enforced`** — `BOMI-IMPL-017-RESIDUAL-RECONCILIATION-001.md`. **Unchanged.**

---

## 6. IMPL-018, IMPL-019, IMPL-020, IMPL-021

### 6.1 Authoritative definitions

**None registered.**

| Package | Finding |
| ------- | ------- |
| **IMPL-018** | **UNKNOWN / NOT REGISTERED** — mentioned only as “do not invent” in IMPL-017 closure docs (`BOMI-IMPL-017-PACKAGE-CLOSURE-REVIEW.md` §107) |
| **IMPL-019** | **UNKNOWN / NOT REGISTERED** — no scope file, no `implementation-register.md` row |
| **IMPL-020** | **UNKNOWN / NOT REGISTERED** |
| **IMPL-021** | **UNKNOWN / NOT REGISTERED** |

### 6.2 What the repo *does* define for “what comes next” (not numbered 018–021)

| Track | Register location | Meaning |
| ----- | ----------------- | ------- |
| **Deferred product capabilities** | `deferred-scope-register.md` §1 | P10 C4–C12, P11/P09 extended UI, AI runtime, offline, etc. |
| **Platform operationalisation gates** | `deferred-scope-register.md` §1B | `PLAT-R2-LIFECYCLE`, `PLAT-QUEUE-WORKERS`, `PLAT-OBSERVABILITY`, etc. |
| **Deployment gates** | §4 | `GATE-STAGING`, `GATE-DSAMS`, `GATE-PROD` |
| **D Sams** | Not a package | Pilot deployment gate (`DEC-006`) |

**Sequential rule:** Owner **must register** the next package (or extend an existing scope document) before implementation. **Do not infer** IMPL-018 = “Supabase Auth” or similar without an owner scope file.

---

## 7. Repository architecture and code completeness

### 7.1 Monorepo layout

| Path | Role | Completeness |
| ---- | ---- | ------------ |
| `apps/server` | NestJS API | **IMPLEMENTED** — 11 controllers + health |
| `apps/web` | Next.js PWA | **PARTIAL** — broad nav; permission-gated data |
| `packages/permissions` | Permission resolution | **IMPLEMENTED** |
| `packages/validation` | Zod contracts | **IMPLEMENTED** (core, business-control, onboarding) |
| `packages/contracts` | Shared types | **IMPLEMENTED** (thin) |
| `packages/design-system` | Tokens/CSS | **MINIMAL** |
| `database/migrations` | `0001`–`0016` | **IMPLEMENTED** |
| `database/policies` | `001`–`016` RLS | **IMPLEMENTED** |
| `scripts/database/*` | Isolation, hosted, onboarding verification | **EXTENSIVE** |

### 7.2 Module boundaries

Server **application services** under `apps/server/src/modules/*` mirror accepted IMPL domains (organisation, workforce, workflow, finance, procurement, food-and-beverage, reporting, ai, hospitality, construction, onboarding, tenants). **HTTP layer** is thin controllers + `AuthorisedRequestRunner`. **No accidental microservice split.**

### 7.3 Configuration

- Server: `DATABASE_URL_APP`, `SUPABASE_JWT_*` (Render).
- Web: `BOMI_API_URL` (Vercel Production); local fallback `127.0.0.1:4000` in `api.server.ts` when unset.
- **No `NEXT_PUBLIC` secrets** in web grep.

### 7.4 D Sams hardcoding

Grep shows **no pilot-specific tenant IDs** in application code; test/fixture name “Oven” only. **DEC-006** respected at code level.

---

## 8. Database, security, and tenant isolation

| Topic | Status | Evidence |
| ----- | ------ | -------- |
| Schema head (hosted) | **VERIFIED** | `ONBOARDING_THROUGH_0016`, hosted execution 001 |
| RLS policies | **IMPLEMENTED** | 16 policy SQL files |
| `bomi_login` → `SET LOCAL ROLE bomi_app` | **VERIFIED** (staging) | Pooler rehearsal + Render TLS fix (`uselibpqcompat=true`) |
| Tenant isolation script | **IMPLEMENTED** | `scripts/database/tenant-isolation.mjs` (large matrix) |
| R9 | **OPEN** | `0014` partial acceptance; deferred-scope §2 |
| RES-1–8 | **OPEN** | deferred-scope §2 |
| `authority_limits` | **not_enforced** | IMPL-003 catalogue only |
| Hosted destructive tests | **NOT RUN** in this audit | Per assignment |

---

## 9. Backend / API completeness

| Controller | Approximate coverage |
| ---------- | -------------------- |
| `auth` | Session + tenants |
| `organisation` | Core org CRUD/lists |
| `workforce`, `workflow`, `evidence`, `audit` | Core IMPL-014 set |
| `business-control`, `food-and-beverage` | IMPL-015 POST set |
| `operational-read` | IMPL-016 read helpers |
| `onboarding` | IMPL-017 WP02 routes |

**Swagger:** Present on server (per IMPL-014). **Industry modules:** Hospitality/Construction **no dedicated HTTP controllers** beyond shared core — **consistent with deferred P09/P10 HTTP/UI**.

**Auth:** HS256 via `SUPABASE_JWT_SECRET`; **no JWKS** (`IMPL-002` exception #3).

---

## 10. Frontend / PWA completeness

| Area | Status |
| ---- | ------ |
| Routes | Owner, Management, Finance, Procurement, Inventory, Assets, F&B, Workflow, Evidence, **Onboarding** |
| Data source | Server `apiGet` + `/api/bomi` proxy — **not mock** in production |
| Login | **Manual HS256 JWT + tenant UUID** (`LoginForm.tsx`) |
| Route guard middleware | **NOT IMPLEMENTED** |
| Manifest | **MINIMAL** (`manifest.ts`) |
| Service worker / offline | **NOT IMPLEMENTED** (`sw.js` 404) |
| WP03 acceptance | **Mock API** Playwright — **not upgraded** to live proof in acceptance record |

---

## 11. Business-module completeness

| Module | DB + app services | HTTP | PWA workspaces |
| ------ | ----------------- | ---- | -------------- |
| Universal core (org, workforce, workflow) | **IMPLEMENTED** | **PARTIAL** | **CONNECTED** (reads/forms) |
| Finance / procurement / inventory / assets | **IMPLEMENTED** | **POST APIs** | **CONNECTED** |
| F&B | **IMPLEMENTED** | **POST APIs** | **CONNECTED** (forms) |
| Reporting / assurance | **IMPLEMENTED** | **READ** | **PARTIAL** |
| AI | **IMPLEMENTED** storage | **NONE** live AI | **NONE** |
| Hospitality | **IMPLEMENTED** R1 DB | **NONE** industry API | **NONE** |
| Construction | **IMPLEMENTED** C1–C3 | **NONE** industry API | **NONE** |
| Onboarding | **IMPLEMENTED** | **YES** | **YES** (list/detail; create UI gap — §13) |

---

## 12. AI and management intelligence

| Capability | Status |
| ---------- | ------ |
| DB tables, citations, proposals | **IMPLEMENTED** (IMPL-011) |
| Provider adapters / LLM calls | **NOT IMPLEMENTED** (`P12-AI-RUNTIME` deferred) |
| Configuration application UI | **NOT IMPLEMENTED** (`P12-AI-CONFIG-UI` deferred) |
| Governance | **DEC-012** — no autonomous consequential decisions |

---

## 13. WP05 findings reconciled against approved scope

Reference: `docs/implementation/BOMI-IMPL-017-WP05-PRODUCTION-PWA-VERIFICATION-001.md`.

### P1-001 — No Supabase Auth; manual JWT paste

| Question | Answer |
| -------- | ------ |
| Code | `apps/web/src/components/LoginForm.tsx`, `apps/web/src/app/api/session/route.ts` |
| Behaviour | User pastes bearer token; server sets httpOnly cookies; verifies via Render |
| Approved design? | **IMPL-016 scope:** “No hosted auth provider redesign.” **DEC-014 / P13:** Supabase Auth approved at platform level, but **not implemented** as end-user login in PWA |
| IMPL-017 vs later | **LATER / PLATFORM** — not Stage 1 onboarding scope; aligns with `GATE-STAGING` / `PLAT-AUTH-CORE-API` residual (full Auth UX) |
| Blocks IMPL-017 package? | **Only if owner defines package acceptance to require production operator auth** — **not in Stage 1 scope 001** |
| Fix now? | **Investigate / defer** unless owner amends acceptance criteria |
| Treatment | **DEFER** to future registered platform package or D Sams gate; document as **known staging operator procedure** |

### P1-002 — Onboarding “new draft” disabled when org nodes = 0

| Question | Answer |
| -------- | ------ |
| Code | `apps/web/src/app/(app)/onboarding/new/page.tsx`, `ApiForm.tsx` (requires scope nodes) |
| Behaviour | Button disabled; API allows `{ scopeType: "tenant" }` (`packages/validation/src/onboarding.ts`) |
| Contract violation? | **YES** — Zod allows tenant-wide create; UI prevents it without org nodes |
| IMPL-017? | **YES — WP03 integration defect** within accepted WP boundary |
| Blocks package acceptance? | **Likely YES** if owner expects PWA create journey per scope §2 (create draft) |
| Minimal fix | Tenant-wide path when `listNodes()` empty (scope false + hidden `scopeType: tenant`) |
| Treatment | **FIX NOW** (small scoped deploy) — **owner authorisation required for code/deploy** |

### P1-003 — Unauthenticated HTTP 200 on app shell routes

| Question | Answer |
| -------- | ------ |
| Code | No `middleware.ts`; `/(app)/*` renders without session |
| Behaviour | Shell/nav visible; SSR data shows Unavailable; `/api/bomi` → 401 |
| Security impact | **Low for data** (proxy gated); **medium for UX/reconnaissance** |
| IMPL-016 contract? | **Silent login redirect not required** in scope; session proxy security is backend |
| IMPL-017? | **Shared PWA platform** — not onboarding-specific |
| Blocks IMPL-017? | **Policy choice** — recommend fix for product readiness, not necessarily WP04 disposable acceptance |
| Treatment | **FIX NOW** (middleware) as **platform hygiene** OR **ACCEPT AS KNOWN** for staging-only with documented risk |

### P1-004 — Proxy 400 when `scopeId` sent with tenant scope

| Question | Answer |
| -------- | ------ |
| Code | `packages/validation/src/onboarding.ts` — `tenant scope requires scopeId=null`; `ApiForm` always sends `scopeId` when scope enabled |
| Contract | **Approved Zod contract** |
| IMPL-017? | **YES** — UI/proxy integration bug |
| Treatment | **FIX NOW** alongside P1-002 (omit `scopeId` for tenant-wide) |

---

## 14. Hosted and Production readiness

| Item | Status | Evidence |
| ---- | ------ | -------- |
| Supabase hosted | **VERIFIED** | `wadhuazwjgyvdcfceunu`, migrations through `0016` |
| Render API | **VERIFIED** | `https://bomi-gtxf.onrender.com`, health, A2–A7 |
| Vercel PWA | **VERIFIED** deploy | `dpl_G11g8qsniHoTJbC3imEwnys5K3Ht`, `BOMI_API_URL` set |
| Browser E2E production | **PARTIALLY VERIFIED** | Login + list/detail **PASS**; create UI **FAIL** |
| TLS pool | **VERIFIED** | `uselibpqcompat=true` |
| Observability | **NOT IMPLEMENTED** | `PLAT-OBSERVABILITY` deferred |
| Backup/PITR | **LIMITED** | Manual dumps; Free tier — C-17 qualified PASS |
| Offline / SW | **NOT IMPLEMENTED** | — |
| D Sams / GATE-PROD | **NOT READY** | deferred-scope §4 |

**Staging-like deployment ≠ production business platform.**

---

## 15. Consolidated outstanding-work register

| ID | Description | Source | Related P / IMPL | Class | Severity | Dependency | Recommendation | Acceptance impact |
| -- | ----------- | ------ | ---------------- | ----- | -------- | ---------- | -------------- | ----------------- |
| AUD-001 | **R9** open | deferred-scope §2 | P13, IMPL-014 | Risk | **Critical** (platform) | Supabase role verification | Platform programme; not IMPL-017 waiver | All deployment gates |
| AUD-002 | **RES-1–8** open | acceptance reviews | IMPL-002–012 | Risk | High | Break-glass discipline | Document; close per package rules | Pilot/production |
| AUD-003 | **`authority_limits` not enforced** | IMPL-003 | P06/P07 | Decision | High | Owner rules + implementation | Defer activation | Financial approvals live |
| AUD-004 | **IMPL-017 package not accepted** | IMPL-017.md | IMPL-017 | Incomplete | High | C-16 PWA + owner C-18 | Owner decision | C-18 |
| AUD-005 | Onboarding UI tenant create blocked (P1-002/004) | WP05 verification | IMPL-017 WP03 | **Defect** | High | — | Fix + redeploy PWA | IMPL-017 closure |
| AUD-006 | No Supabase Auth login UX (P1-001) | WP05 verification | P16, GATE-STAGING | Deferred scope | High | New package scope | Defer unless owner expands acceptance | D Sams, GATE-PROD |
| AUD-007 | No app route auth middleware (P1-003) | WP05 verification | IMPL-016 | Tech debt / hygiene | Medium | — | Fix or accept staging | Product readiness |
| AUD-008 | Live R2 bytes / checksum | PLAT-R2-LIFECYCLE | P08, RES-2 | Deferred | High | Bucket + ADR-007 | Defer | Evidence upload |
| AUD-009 | `pgmq` workers | PLAT-QUEUE-WORKERS | P18 | Deferred | Medium | ADR-002 | Defer | Async jobs |
| AUD-010 | P10 C4–C12 | deferred-scope | P10 | Deferred | Low (sequence) | Owner scope | Defer | Construction full |
| AUD-011 | P09 H2–H10 HTTP/UI | deferred-scope | P09 | Deferred | Medium | Platform APIs | Defer | Hospitality clients |
| AUD-012 | P11 full operational UI | deferred-scope | P11 | Deferred | High | D Sams gate | Defer | F&B pilot |
| AUD-013 | Offline PWA / service worker | P16, WP05 | IMPL-016 | Deferred | Medium | PLAT-OFFLINE-SYNC | Defer | Field ops |
| AUD-014 | Repo-wide Prettier drift | WP02–04 acceptance | — | Tech debt | Low | Hygiene PR | Fix when authorised | Not acceptance criterion |
| AUD-015 | Record staleness (reconciliation-002, hosted C-16) | Multiple docs | — | Documentation | Low | Evidence refresh | Update registers on owner approval | Clarity only |
| AUD-016 | **IMPL-018–021 undefined** | implementation-register | — | Planning gap | Medium | Owner registration | **Owner must register next package** | Sequence |

---

## 16. Risks, conflicts, and unresolved owner decisions

1. **R9 + TEMP boundary** before external exposure — material (`deferred-scope-register.md`).
2. **HS256-only** vs future Supabase JWKS (`ADR-004` pending).
3. **Free-tier** hosting (Render spin-down, Supabase Free limits) — documented; not production HA.
4. **Acceptance vs git history** — multiple packages accepted against commits with **large uncommitted** histories at time of review; current `main` at `36dc3d5` — owner should confirm **baseline commit** for audits.
5. **Register lag** — update `implementation-register.md` / `approval-register.md` WP05 row after owner reviews production verification.
6. **No IMPL-018+** — risk of **scope creep** into IMPL-017 closure without new gate.

---

## 17. Recommended sequential completion strategy

1. **Owner decision: IMPL-017 package acceptance criteria** — confirm whether C-16 requires **production PWA NOT READY** resolved or accepts **API + partial PWA** with documented operator JWT procedure.
2. **If closure requires PWA onboarding create:** authorise **minimal PWA fix** (AUD-005, AUD-007 optional) — **deploy only with approval**; re-run WP05 verification checklist.
3. **Record package acceptance (C-18)** only after owner satisfied — **do not** close R9/RES via package acceptance.
4. **Refresh governance registers** (implementation + approval) to match Dec 7 assurance — **documentation only**, no rewrite of WP01–04 acceptance bodies.
5. **Owner registers next implementation package** (may map from deferred register tracks: e.g. R2 lifecycle, Auth UX, D Sams prep) — **not IMPL-018 by number until registered**.
6. **Parallel platform programme** (R9 independent verification on hosted roles, monitoring vendor, R2 bucket) — **does not block** IMPL-017 WP acceptance if owner waives for staging-only.
7. **Do not start** Hospitality/Construction/F&B extended UI or AI runtime without **new scope documents**.

---

## 18. Evidence appendix

### 18.1 Key documents (by topic)

| Topic | Path |
| ----- | ---- |
| Phase index P00–P21 | `docs/implementation/phase-register.md` |
| Package execution | `docs/implementation/implementation-register.md` |
| Owner acceptance | `docs/implementation/approval-register.md` |
| Deferred + residuals | `docs/implementation/deferred-scope-register.md` |
| Decisions | `docs/project-history/BOMI_MASTER_DECISION_REGISTER.md` |
| IMPL-017 scope | `docs/implementation/BOMI-REUSABLE-BUSINESS-ONBOARDING-STAGE-1-SCOPE-001.md` |
| IMPL-017 closure | `docs/implementation/BOMI-IMPL-017-PACKAGE-CLOSURE-CONSOLIDATED-001.md` |
| Hosted DB | `docs/implementation/BOMI-IMPL-017-HOSTED-EXECUTION-EVIDENCE-001.md` |
| A2–A7 | `docs/implementation/BOMI-IMPL-017-WP05-HOSTED-ASSURANCE-EVIDENCE-001.md`, `scripts/hosted/hosted-assurance-a2-a7.mjs` |
| Production PWA | `docs/implementation/BOMI-IMPL-017-WP05-PRODUCTION-PWA-VERIFICATION-001.md` |
| P20/P21 PDF source | `docs/project-history/source/3. P16b EXT to P21 plus master prompt - Nwosu - Management Services Platform.pdf` |

### 18.2 Code anchors (WP05 / defects)

| Item | Path |
| ---- | ---- |
| Login form | `apps/web/src/components/LoginForm.tsx` |
| Session API | `apps/web/src/app/api/session/route.ts` |
| API proxy | `apps/web/src/app/api/bomi/[...path]/route.ts` |
| Backend URL resolution | `apps/web/src/lib/api.server.ts` |
| Onboarding new page | `apps/web/src/app/(app)/onboarding/new/page.tsx` |
| ApiForm scope | `apps/web/src/components/ApiForm.tsx` |
| Onboarding Zod | `packages/validation/src/onboarding.ts` |
| Nest modules | `apps/server/src/bootstrap/app.module.ts` |

### 18.3 Tests (existing; not re-run in this audit if mutating)

| Script | Purpose |
| ------ | ------- |
| `npm run test:isolation` | Tenant isolation matrix |
| `npm run test:onboarding-wp04` | IMPL-017 WP04 orchestrator |
| `scripts/hosted/hosted-assurance-a2-a7.mjs` | Hosted API A2–A7 |
| `apps/web/tests/onboarding-pwa.spec.ts` | WP03 Playwright (mock API) |

### 18.4 Git reference (read-only)

- **HEAD (observed):** `36dc3d5` — message references Render connection / IMPL-017 hosting work.
- **Historical accepted HEAD cited in registers:** `d9ff3cca`, `1555b666`, etc. — see `approval-register.md` per package.

---

**End of audit.** Await explicit owner authorisation before any implementation, register update that rewrites acceptance, or new package registration.
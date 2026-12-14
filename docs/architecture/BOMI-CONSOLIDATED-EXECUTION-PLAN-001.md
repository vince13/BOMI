# BOMI — Consolidated Execution Plan 001

**Date:** 8 December 2026. Updated 14 December 2026 with SC-FND owner acceptance and SC-REG local hardening.
**Type:** Programme delivery plan (post–STEP-01 governance).  
**Authority:** Owner accelerated execution directive; **does not** authorise hosted SQL, production deploy, infrastructure spend, or IMPL package registration without separate owner approval.  
**Roadmap source of truth:** `docs/architecture/BOMI-COMPLETION-ROADMAP-001.md` (STEP-01–16 unchanged).  
**Evidence baseline:** `docs/architecture/BOMI-POST-IMPL-017-COMPLETION-AUDIT-001.md`.

---

## Executive summary

| Item                                | Decision                                                                                                                                                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Governance**                      | **STEP-01** — C-18 + registers + audit/roadmap/plan reconciled in a **documentation-only** local commit; **`git push` awaits owner authorisation**.                                                                                                                       |
| **Delivery model**                  | Seven **workstreams** (A–G): A–F group dependency-compatible roadmap STEPs; **G — Storefront Commerce** is a separate reusable customer-commerce track outside STEP-01–16. Existing STEP identifiers and acceptance boundaries are **preserved**.                         |
| **Serial foundation**               | **Workstream A** then **B** (staging gate inside B) must precede trustworthy pilot/production work. **C** overlaps late B once auth/R2 minimum exist. **D** follows C patterns for F&B first. **E** parallelises with late C/D after queues/auth. **F** is last.          |
| **Next substantial implementation** | **Workstream A — Platform integrity and security** (roadmap **STEP-02**, **STEP-05** partial, **STEP-09** spec-only track). **Proposed package label:** _Platform integrity and security_ — **not** registered as IMPL-018 until owner approves scope after STEP-01 push. |
| **Storefront Commerce (G)**         | **Registered 14 Dec 2026.** SC-FND Phase 1 **owner-accepted locally**; SC-REG operational hardening implemented locally and ready for acceptance. No hosted migration, deployment or live commerce performed.                                                             |
| **Explicitly not started**          | Hosted R9 execution, staging provisioning, hosted Storefront Commerce migration/deployment, GATE-DSAMS, GATE-PROD, live customer commerce.                                                                                                                                |

---

## Workstream map (STEP → workstream)

| Workstream | Name                                    | Roadmap STEPs                                                     | Primary outcome                                                                                                                                                      |
| ---------- | --------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A**      | Platform integrity and security         | 02, 05, 09 (+ RES/R9 reassessment)                                | Verifiable multi-tenant security posture: hosted **R9** closure or bounded open record; auth productization path; authority-limits specification; regression harness |
| **B**      | Infrastructure and operational services | 03, 04, 06, 07, 08                                                | Staging gate + R2 bytes + observability + workers + backup drill                                                                                                     |
| **C**      | Core management operations completion   | 10 (+ extensions to workforce/workflow/finance/PWA from audit §4) | Full operational PWA/API over **accepted** domain kernel                                                                                                             |
| **D**      | Industry operations                     | 10 (F&B depth), 11, 12                                            | `P11-FB-OPS-UI`, `P09-HOSP-EXT`, `P10-C4–C12` — reusable modules, not D Sams hardcoding                                                                              |
| **E**      | Intelligence, offline, integrations     | 13, 14                                                            | AI runtime, selective offline sync, integration foundations                                                                                                          |
| **F**      | Pilot and production readiness          | 15, 16                                                            | GATE-DSAMS (Gate A only unless Gate B approved), GATE-PROD                                                                                                           |
| **G**      | Storefront Commerce                     | **None assigned** (outside STEP-01–16)                            | Reusable customer-commerce contracts, catalogue, delivery, customers, orders, payments, notifications and storefront models                                          |

**Note:** STEP-10 appears in both **C** (minimum core ops for pilots) and **D** (F&B industry depth). Delivery treats **C** as shared shells/workflows and **D** as F&B/Hospitality/Construction product depth; one implementation tranche may span both when dependencies allow. The **F → G** edge denotes production customer-commerce go-live dependency, not Phase 1 design dependency.

---

## Dependency graph (workstreams)

```mermaid
flowchart LR
  A[A Platform integrity]
  B[B Infrastructure ops]
  C[C Core mgmt ops]
  D[D Industry ops]
  E[E Intelligence offline]
  F[F Pilot prod gates]
  G[G Storefront Commerce]

  A --> B
  B --> C
  B --> D
  C --> D
  A --> C
  B --> E
  C --> E
  D --> F
  B --> F
  A --> F
  E --> F
  A --> G
  B --> G
  C --> G
  D --> G
  F -. production go-live .-> G
```

**Concurrency rules**

| May run in parallel (after A completes)                                      | Must stay serial                                                 |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| B6 observability vs B4 R2 (different repos/env) once STEP-03 decisions exist | A hosted **R9** verification before claiming staging security    |
| E13 AI design vs D11 hospitality **design** (no shared migrations)           | Shared migrations `0017+`, auth session contract, tenant context |
| C10 PWA workflows per domain (finance vs F&B) if no schema conflict          | B before hosted byte uploads; F before production                |

---

## Workstream A — Platform integrity and security

### Objective

Establish an evidence-backed security and isolation posture so later work does not build on unverified **R9**, unclear auth UX, or unspecified authority limits.

### Roadmap coverage

- **STEP-02** — Hosted R9 bounded residual closure verification (`BOMI-IMPL-014-SCOPE.md` §6 nine criteria).
- **STEP-05** — Authentication productization (**P1-001**; optional **P1-003** shell middleware).
- **STEP-09** — Authority limits specification (`authority_limits.enforcement` remains `not_enforced` until separate activation approval).

### Deliverables (single consolidated delivery)

1. **R9 evidence pack** — Pooler/`bomi_login`/`TEMP` matrix on owner-authorised hosted project; residual register update only if owner accepts closure or reaffirms open status.
2. **RES/R2 triage** — Classify RES-1–8 and R2/RES-2: fix in-scope vs document deferral; no silent waiver.
3. **Auth delivery** — Per **ADR-004** decision: Supabase Auth UX **or** hardened operator runbook + staging E2E (extends `scripts/hosted-assurance-a2-a7.mjs` patterns); regression tests for JWT verifier (`verify-supabase-jwt.ts`).
4. **Authority limits spec** — Business rules document + implementation options; **no activation** without owner sign-off.
5. **Security regression suite** — Extend `tenant-isolation.mjs` / Jest for any changes; document Playwright runner constraints (mac13).

### Reuse (do not rebuild)

- Migrations `0014_r9_hardening.sql`, `014_r9_hardening_rls.sql`; IMPL-014 WP02–03 auth/session; IMPL-002 session model.

### Acceptance criteria

| Criterion        | Evidence                                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| R9               | Nine-point matrix PASS **or** owner-signed bounded-open record                                                                      |
| Tenant isolation | Disposable + (where authorised) hosted isolation harness PASS                                                                       |
| Auth             | Staging operator can complete session + mutation without manual JWT paste **or** documented interim procedure with owner acceptance |
| Authority limits | Approved spec; DB remains `not_enforced` unless activation approved                                                                 |

### Owner decisions required before/during A

- Authorise **hosted** read-only verification SQL / Supabase dashboard checks for R9.
- **ADR-004** JWT mode (HS256 continue vs JWKS).
- Whether **P1-003** login middleware is in-scope for first tranche.

### Blocks

- All meaningful **GATE-STAGING**, **GATE-DSAMS**, **GATE-PROD** work until R9 posture is known and auth path is stable.

---

## Workstream B — Infrastructure and operational services

### Objective

Reusable operational infrastructure: staging stack, evidence bytes, async jobs, observability, recoverability — **in parallel with** the **frontend UX audit** and design-system foundation (`docs/architecture/BOMI-PRODUCT-EXPERIENCE-DIRECTIVE-001.md`).

### Roadmap coverage

**STEP-03**, **STEP-04**, **STEP-06**, **STEP-07**, **STEP-08**.

### Deliverables

1. **Frontend audit + backlog** — `docs/architecture/BOMI-FRONTEND-AUDIT-AND-BACKLOG-001.md` (route inventory, defects, BL-xx priorities).
2. **Design system spec + tokens + `@bomi/ui` primitives** — `docs/architecture/BOMI-DESIGN-SYSTEM-SPEC-001.md`, `packages/design-system`, `packages/ui`.
3. **GATE-STAGING checklist** — ADR owner decisions recorded (`deferred-scope-register.md` §3; Fly.io ADR-002, Resend ADR-009, monitoring ADR-011, R2 ADR-007).
4. **R2 lifecycle** — Private bucket, presigned upload/confirm, checksum; closes **RES-2** byte path for evidence.
5. **Workers** — `pgmq` worker process (ADR-008), tenant-safe job context.
6. **Observability** — OTEL export + alert smoke test (`monitoring.md` redaction).
7. **Backup/restore** — Paired DB+R2 drill, RPO/RTO (ADR-013).

### Dependencies

- Workstream **A** complete (R9 + auth minimum).
- Owner approvals for vendors, staging projects, buckets (no autonomous spend).

### Acceptance criteria

| Criterion | Evidence                                                       |
| --------- | -------------------------------------------------------------- |
| Staging   | Synthetic-data operation documented; no production client data |
| R2        | Round-trip upload + tenant key prefix + no public ACL          |
| Workers   | Enqueue/retry/isolation integration test                       |
| Recovery  | Drill report with metadata/byte reconciliation                 |

---

## Workstream C — Core management operations

### Objective

Complete **shared** operational surfaces on the accepted kernel **and deliver the principal frontend redesign** (premium shell, dashboard, design-system rollout, entity pickers replacing UUID forms, standard UX states) — **without** rewriting IMPL-001–013 domain logic.

### Roadmap coverage

Primarily **STEP-10** shared portion; audit capability areas 4–9, 17 (`BOMI-POST-IMPL-017-COMPLETION-AUDIT-001.md` §4).

### Deliverables

1. HTTP + PWA completion for business-control domains beyond IMPL-015 POST slice and IMPL-016 read shells.
2. Workflow/approval operator UX; finance reconciliation views; procurement/inventory operational flows.
3. Reporting dashboards consuming IMPL-010 read models (no ledger mutation via reports).
4. Evidence capture wired to **B** R2 when available.

### Dependencies

- **A** auth; **B** R2 for file evidence; accepted IMPL-004–008, 010 DB.

### Acceptance criteria

Staging E2E per domain; isolation unchanged; OpenAPI/Zod parity with existing controllers.

---

## Workstream D — Industry operations

### Objective

Approved industry modules operational on platform foundations, **using the Workstream C design system** (F&B first for D Sams pilot — not separate visual identity).

### Roadmap coverage

**STEP-10** (`P11-FB-OPS-UI`), **STEP-11** (`P09-HOSP-EXT`), **STEP-12** (`P10-C4–C12` phased).

### Deliverables

| Industry     | Scope anchor                     | Implementation approach                                            |
| ------------ | -------------------------------- | ------------------------------------------------------------------ |
| F&B          | `deferred-scope-register.md` P11 | Extend `food-and-beverage.controller.ts` + PWA; reuse IMPL-009/015 |
| Hospitality  | IMPL-012 H2–H10                  | Migrations/APIs following IMPL-012 integration pattern             |
| Construction | P10 C4–C12 chain                 | Phased migrations per deferred register §1.A                       |

**D Sams** configuration stays in **Workstream F** (pilot gate), not embedded in reusable modules.

### Sequencing recommendation

1. F&B operational depth (unblocks **GATE-DSAMS** minimum).
2. Hospitality extension (can lag pilot if owner prioritises D Sams).
3. Construction C4–C12 in approved dependency order (may be multiple owner-scoped packages inside STEP-12).

---

## Workstream E — Intelligence, offline, integration

### Objective

AI runtime, governed tooling, selective offline PWA, cross-module intelligence, integration hooks.

### Roadmap coverage

**STEP-13**, **STEP-14**.

### Deliverables

1. Provider adapters + citation enforcement (IMPL-011 boundaries).
2. Configuration UI for AI-assisted setup (human-reviewed).
3. Service worker + sync strategy for approved capture-only flows (`sw.js` today **404** per WP05 verification).
4. Notification/integration stubs building on **B** workers.

### Dependencies

- Reliable operational records (**C**/**D**); **B** queues; **A** permissions/audit.

---

## Workstream F — Pilot and production readiness

### Objective

Controlled transition to pilot and production **only** with owner gates.

### Roadmap coverage

**STEP-15** (`GATE-DSAMS`), **STEP-16** (`GATE-PROD`).

### Boundaries

- **Gate A** (approved): pilot planning and configuration patterns.
- **Gate B / go-live:** **not approved** — no crossing without explicit owner directive.
- **DEC-023** production business data remains blocked until STEP-16 criteria.

### Deliverables

1. Pilot runbook, training, parallel operation checklist (`deferred-scope-register.md` §4).
2. Security/ops verification summary from A+B.
3. Production gate packet: restore drill, monitoring, unresolved residual disposition.

---

## Workstream G — Storefront Commerce

### Objective

Build reusable, multi-business commerce infrastructure that lets businesses managed through BOMI operate customer-facing storefronts while BOMI remains authoritative for business operations.

### Programme placement

- **Workstream G is distinct from existing `G-C1`–`G-C5`, `G-INDUSTRY` and `GATE-*` labels.** Those remain owned by their existing workstreams.
- **Separate from Workstreams A–F.**
- **Outside STEP-01–16; no STEP assigned.**
- **Independent of Milestone 6 and D Sams internal operational readiness.**
- Production customer-commerce go-live follows Workstream F readiness and a separate storefront go-live gate.

### Roadmap coverage

No STEP number assigned. The owner approved Workstream G registration and Phase 1 scope on 14 December 2026; Phase 1 engineering was then authorised and completed locally with disposable verification.

### Approved Phase 1 scope

**Phase 1 — Storefront Commerce Contract and Core Foundation** was approved as **design/contract only** and then implemented locally:

- commerce architecture and boundaries;
- storefront registry/service-auth contracts;
- catalogue/variants/media/pricing/availability/publication contracts;
- catalogue authority and permission architecture;
- Nigerian geography/delivery/collection contracts;
- guest/registered customer and consent/policy model;
- quote/order/idempotency/guest-tracking contracts;
- public commerce API/error taxonomy;
- rate-limit/audit/abuse architecture;
- public product-media architecture;
- threat model and security acceptance;
- proposed migration design and implementation sequence;
- package dependency/verification strategy.

Phase 1 engineering is implemented locally. It does **not** authorise hosted migrations, deployment or live customer commerce.

### Package labels

Storefront Commerce packages use **SC-*** mnemonic labels, not Workstream A–F letters and not `BOMI-IMPL-*` numbers:

`SC-FND`, `SC-REG`, `SC-CAT`, `SC-DEL`, `SC-CUS`, `SC-ORD`, `SC-PAY`, `SC-NOT`, `SC-INT`.

### Boundaries

- BOMI remains authoritative for business operations.
- D Sams remains a separate frontend; no `apps/web` merge.
- Customer identity remains separate from operator/workforce identity.
- F&B kitchen/service orders are not customer orders without an explicit contract.
- Monnify remains an unapproved candidate.
- Live payments and real D Sams orders remain outside Phase 1.
- No P22, STEP, IMPL or migration number is created by this workstream registration.

### Record

`docs/implementation/storefront-commerce/BOMI-WORKSTREAM-G-REGISTRATION-AND-PHASE-1-APPROVAL-001.md`

---

## STEP status tracker (programme)

| STEP | Title                 | Status (8 Dec 2026)                                                                           | Workstream |
| ---- | --------------------- | --------------------------------------------------------------------------------------------- | ---------- |
| 01   | Programme governance  | **Owner-accepted** — `origin/main` **a066779**                                                | —          |
| 02   | Hosted R9 closure     | **Technically complete (bounded)** — disposable PASS; HTTP PASS; catalog criterion **7 OPEN** | A          |
| 03   | Staging gate          | Not started                                                                                   | B          |
| 04   | R2 lifecycle          | Not started                                                                                   | B          |
| 05   | Auth productization   | **Technically complete** — runbook + middleware + mint script                                 | A          |
| 06   | Observability         | Not started                                                                                   | B          |
| 07   | Queue workers         | Not started                                                                                   | B          |
| 08   | Backup/recovery       | Not started                                                                                   | B          |
| 09   | Authority limits spec | **Technically complete** — specification only; not enforced                                   | A          |
| 10   | F&B / core ops        | Not started                                                                                   | C + D      |
| 11   | Hospitality ops       | Not started                                                                                   | D          |
| 12   | Construction C4–C12   | Not started (deferred baseline)                                                               | D          |
| 13   | AI runtime            | Not started                                                                                   | E          |
| 14   | Offline sync          | Not started                                                                                   | E          |
| 15   | GATE-DSAMS            | Not started                                                                                   | F          |
| 16   | GATE-PROD             | Not started                                                                                   | F          |

---

## Next substantial implementation assignment

### Assignment

**Workstream A — Platform integrity and security** (first implementation tranche after STEP-01 push is authorised).

### Why next

- Roadmap **STEP-02** and security residuals are explicit prerequisites for **STEP-03** and honest staging/pilot claims.
- Consolidates micro-STEPs 02+05+09 into one engineering outcome without re-opening IMPL-017 or IMPL-001–016 acceptance.
- No schema churn that blocks parallel **design** for B/C.

### Scope (proposed)

| In scope                                                    | Out of scope                                |
| ----------------------------------------------------------- | ------------------------------------------- |
| Hosted R9 verification execution (owner-authorised)         | R2 buckets, workers, deploy                 |
| RES classification + fixes that are security/data-integrity | Hospitality/construction features           |
| Auth UX or approved interim runbook + tests                 | `authority_limits` activation               |
| Authority limits specification document                     | GATE-DSAMS / GATE-PROD                      |
| Consolidated implementation report + acceptance matrix      | Registering IMPL-018 without owner approval |

### Prerequisites

1. Owner authorises **git push** for STEP-01 commit.
2. Owner authorises **hosted verification** activity for R9 (read-only / evidence capture).
3. ADR-004 direction confirmed (can default to extend HS256 + runbook if owner defers JWKS).

### Verification before owner review

- Local: full `pnpm` test/typecheck/lint/isolation as applicable to changes.
- Hosted: R9 matrix artifact; auth staging E2E artifact.
- Documentation: single `docs/implementation/` report (package ID assigned when registered).

---

## Package registration policy

- **STEP-xx** remain coordination IDs.
- Register **one implementation package** per substantial workstream delivery (or per Construction slice inside STEP-12), with owner-approved scope doc.
- **Next proposed name:** Platform integrity and security — **identifier TBD** (not assumed IMPL-018).
- **Workstream G:** SC-FND Phase 1 owner-accepted locally; SC-REG local hardening ready for acceptance. Hosted migration/deployment/live commerce requires separate owner authorisation. Package labels are `SC-*`; no `BOMI-IMPL-*` number. Local SC-FND `0030`/`004`/`027`; SC-REG `0031`/`005`/`028`.

---

## Stop

Await owner:

1. Approval of this consolidated plan.
2. **Authorisation to push** STEP-01 documentation commit.
3. **Authorisation to begin Workstream A** (hosted R9 + implementation scope).

No hosted or production operations until (1)–(3) as applicable. Hosted Workstream G Phase 1 migration/deployment requires separate authorisation and is not part of this stop condition.

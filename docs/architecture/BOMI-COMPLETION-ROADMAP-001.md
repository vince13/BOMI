# BOMI — Controlled Completion Roadmap 001

**Date:** 7 December 2026. Updated 14 December 2026 with SC-FND owner acceptance and SC-REG local hardening.
**Type:** Programme coordination roadmap (post–IMPL-017 C-18).  
**Authority:** Read-only investigation output — **not** implementation authorisation.  
**Evidence audit:** `docs/architecture/BOMI-POST-IMPL-017-COMPLETION-AUDIT-001.md`.

---

## Executive summary — programme coordination

**STEP-01 (governance):** Documentation reconciliation **prepared locally** (8 December 2026) — C-18 acceptance, registers, audit, roadmap, consolidated plan `docs/architecture/BOMI-CONSOLIDATED-EXECUTION-PLAN-001.md`. **Owner push authorisation pending** (`origin/main` still `4e87613` until push).

**NEXT SUBSTANTIAL WORK (after STEP-01 push + owner approval):** **Workstream A — Platform integrity and security** — roadmap **STEP-02**, **STEP-05**, **STEP-09** as one delivery. See consolidated execution plan.

| Field             | Content                                                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **STEP**          | **STEP-01** complete locally → then **Workstream A** (STEP-02+05+09)                                                       |
| **Objective**     | Align programme records with C-18; then close or bound **R9**, stabilise auth, specify authority limits.                   |
| **Why next**      | Staging, R2, pilots, and industry depth must not proceed on unverified **R9** and ad-hoc operator JWT procedures.          |
| **Prerequisites** | Owner approves consolidated plan; **authorises git push** for STEP-01; authorises hosted R9 verification for Workstream A. |
| **Blocked**       | Hosted/production implementation until above.                                                                              |

### Workstream index (STEP grouping)

| Workstream                      | STEPs                         | Document                                   |
| ------------------------------- | ----------------------------- | ------------------------------------------ |
| A Platform integrity & security | 02, 05, 09                    | `BOMI-CONSOLIDATED-EXECUTION-PLAN-001.md`  |
| B Infrastructure & ops          | 03, 04, 06, 07, 08            | same                                       |
| C Core management ops           | 10 (shared)                   | same                                       |
| D Industry ops                  | 10–12                         | same                                       |
| E Intelligence & offline        | 13, 14                        | same                                       |
| F Pilot & production            | 15, 16                        | same                                       |
| G Storefront Commerce           | **None — outside STEP-01–16** | `docs/implementation/storefront-commerce/` |

**Workstream G — Storefront Commerce** was registered by the owner on 14 December 2026 as a separate reusable customer-commerce workstream. It does not alter STEP-01–16, P00–P21, Workstreams A–F or Milestone 6. SC-FND Phase 1 is owner-accepted as a local foundation; SC-REG operational hardening is implemented locally and ready for acceptance. Hosted migration, deployment and live commerce require separate authorisation.

---

## Numbering rules

- **STEP-xx** identifiers coordinate programme order. They are **not** IMPL package numbers.
- Do **not** invent `BOMI-IMPL-018+` until the owner approves scope for the **next ready STEP** and a package definition is registered.
- When a STEP completes, record evidence; **do not renumber** remaining steps.
- At most **one** STEP converts to an implementation package at a time.

---

## Dependency overview

```mermaid
flowchart TD
  S01[STEP-01 Governance]
  S02[STEP-02 R9 hosted closure]
  S03[STEP-03 Staging gate ADRs]
  S04[STEP-04 R2 lifecycle]
  S05[STEP-05 Auth productization]
  S06[STEP-06 Observability]
  S07[STEP-07 Queue workers]
  S08[STEP-08 Backup recovery]
  S09[STEP-09 Authority limits spec]
  S10[STEP-10 F&B ops completion]
  S11[STEP-11 Hospitality ops]
  S12[STEP-12 Construction C4-C12]
  S13[STEP-13 AI runtime]
  S14[STEP-14 Offline sync]
  S15[STEP-15 GATE-DSAMS]
  S16[STEP-16 GATE-PROD]

  S01 --> S02
  S02 --> S03
  S03 --> S04
  S03 --> S05
  S04 --> S08
  S05 --> S10
  S06 --> S03
  S07 --> S13
  S04 --> S10
  S05 --> S15
  S10 --> S15
  S08 --> S16
  S09 --> S16
  S11 --> S12
  S10 --> S11
  S12 --> S16
  S13 --> S16
  S14 --> S12
  S15 --> S16
```

---

## Finite STEP sequence

### STEP-01 — Programme governance closure

| Field            | Content                                                                            |
| ---------------- | ---------------------------------------------------------------------------------- |
| **Objective**    | Approved roadmap + registers reflect IMPL-017 **C-18** and post–IMPL-017 baseline. |
| **Scope**        | Owner approval; documentation commit per audit §10 proposals.                      |
| **Dependencies** | Audit + this roadmap delivered.                                                    |
| **Verification** | Git + register rows.                                                               |
| **Completion**   | Owner records STEP-01 complete.                                                    |

### STEP-02 — Hosted R9 bounded residual closure verification

| Field                 | Content                                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Objective**         | **R9** independently verified **closed** on hosted Supabase (pooler roles, `TEMP` revocation, inherited helpers), or formally documented exception with owner acceptance.                         |
| **Scope**             | Evidence run against `wadhuazwjgyvdcfceunu` (or approved staging project); reconcile with `0014_r9_hardening.sql`, `BOMI-IMPL-014-SCOPE.md` §6, disposable isolation proofs. **No new features.** |
| **Existing evidence** | `database/migrations/0014_r9_hardening.sql`; `hosted-assurance` / isolation harness; **R9 OPEN** in all acceptance records.                                                                       |
| **Remaining work**    | Execute and record nine-criteria staging verification; update **residual register** only with owner-approved closure or bounded open status.                                                      |
| **Dependencies**      | STEP-01.                                                                                                                                                                                          |
| **Verification**      | Documented PASS matrix; no `TEMP` grant to `PUBLIC`/`bomi_app`/`bomi_login`.                                                                                                                      |
| **Acceptance**        | Owner accepts R9 evidence or explicit continued-open residual.                                                                                                                                    |
| **Risks**             | Free-tier/host constraints; false closure claim.                                                                                                                                                  |
| **Package proposal**  | _Deferred naming until STEP-01 approved_ — e.g. platform security verification slice (not IMPL-018 by default).                                                                                   |

### STEP-03 — Staging environment gate (`GATE-STAGING` decisions + readiness)

| Field            | Content                                                                                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Objective**    | Outstanding **ADR** owner decisions recorded; staging stack criteria for synthetic-data operation defined and met.                                          |
| **Scope**        | Decisions in `deferred-scope-register.md` §3 (hosts, JWT mode, Vercel/R2 staging, Resend, monitoring vendor); align with `environments.md`. Not production. |
| **Dependencies** | STEP-02 (R9 posture known).                                                                                                                                 |
| **Verification** | Gate checklist; no client production data.                                                                                                                  |
| **Completion**   | Owner declares `GATE-STAGING` prerequisites satisfied for next operational steps.                                                                           |

### STEP-04 — Live R2 evidence lifecycle (`PLAT-R2-LIFECYCLE`)

| Field                 | Content                                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Objective**         | Evidence objects have **byte-level** persistence, checksum verification, and retention aligned with DB metadata. |
| **Scope**             | Staging R2 bucket; presigned upload/download; post-upload confirmation; `IMPL-006` / `RES-2` reconciliation.     |
| **Existing evidence** | `R2ObjectStorage` contract in server; metadata APIs **IMPL-014** WP03; **no live bucket proof** in acceptance.   |
| **Dependencies**      | STEP-03 (bucket + ADR-007 approval).                                                                             |
| **Verification**      | Round-trip upload/checksum test; tenant key prefix; no public ACLs.                                              |
| **Blocks**            | **GATE-DSAMS**, **GATE-PROD**, field evidence workflows.                                                         |

### STEP-05 — Authentication productization (P1-001; optional P1-003)

| Field                 | Content                                                                                                                                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Objective**         | Operators/end users have a **supported** sign-in path without ad-hoc JWT paste; session lifecycle documented and tested.                                                                                                |
| **Scope**             | Product decision: Supabase Auth UI vs hardened operator procedure + token mint runbook (`hosted-assurance-a2-a7.mjs` pattern). Optional login middleware on `/(app)/*` (P1-003). **Not** reopening IMPL-017 acceptance. |
| **Existing evidence** | HS256 verifier `verify-supabase-jwt.ts`; `/login` manual paste; **P1-001** open; production browser E2E §12.7.                                                                                                          |
| **Dependencies**      | STEP-03 (**ADR-004** JWT mode).                                                                                                                                                                                         |
| **Verification**      | Staging login E2E; no secrets in client bundles; Playwright on supported runner or documented runner constraint.                                                                                                        |
| **Blocks**            | Pilot usability; reduces credential-expiry operator errors.                                                                                                                                                             |

### STEP-06 — Observability (`PLAT-OBSERVABILITY`)

| Field            | Content                                                                                  |
| ---------------- | ---------------------------------------------------------------------------------------- |
| **Objective**    | OpenTelemetry export to **owner-selected** destination; alert path for API/web failures. |
| **Scope**        | `ADR-011`; redaction rules in `monitoring.md`.                                           |
| **Dependencies** | STEP-03 (monitoring vendor decision); staging hosts exist.                               |
| **Verification** | Test alert; trace on sample request; log audit for JWT/secret leakage.                   |

### STEP-07 — Background queue workers (`PLAT-QUEUE-WORKERS`)

| Field            | Content                                                                            |
| ---------------- | ---------------------------------------------------------------------------------- |
| **Objective**    | Async job processing (`pgmq` / ADR-008) with tenant-safe workers.                  |
| **Scope**        | Worker process, enqueue patterns, failure table; excluded from IMPL-014 by design. |
| **Dependencies** | STEP-03 (worker host ADR-002); STEP-05 (auth context in jobs).                     |
| **Verification** | Integration test: enqueue, retry, terminal failure, tenant isolation.              |
| **Blocks**       | Notifications, scheduled exports, **P12-AI-RUNTIME** scale paths.                  |

### STEP-08 — Backup, restore rehearsal, RPO/RTO (`PLAT-BACKUP-RECOVERY`)

| Field            | Content                                                    |
| ---------------- | ---------------------------------------------------------- |
| **Objective**    | Documented **RPO/RTO**; staged DB+R2 paired restore drill. |
| **Scope**        | `ADR-013`, `backup-and-recovery.md`; PITR decision.        |
| **Dependencies** | STEP-04 (R2 bytes exist).                                  |
| **Verification** | Drill report; metadata/byte reconciliation.                |
| **Blocks**       | **GATE-PROD** (`DEC-023`).                                 |

### STEP-09 — Authority limits specification (`CTRL-LIMITS`)

| Field                 | Content                                                                                                                                   |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Objective**         | Owner-approved rules for monetary/quantity limits; implementation path defined.                                                           |
| **Scope**             | Specification + optional activation (**separate owner decision**). `authority_limits.enforcement` remains `not_enforced` until activated. |
| **Existing evidence** | `authority_limits` table; isolation asserts `not_enforced` (`tenant-isolation.mjs`).                                                      |
| **Dependencies**      | STEP-01 (governance); may parallel STEP-04–06.                                                                                            |
| **Verification**      | Spec document; if activated later — trigger/service tests.                                                                                |
| **Blocks**            | High-risk financial approvals at scale; **GATE-PROD** readiness.                                                                          |

### STEP-10 — Food & Beverage operational completion (`P11-FB-OPS-UI`)

| Field                 | Content                                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Objective**         | Remaining **P11** operational controls beyond accepted DB core + **IMPL-015** POST APIs + **IMPL-016** read PWA shells.                          |
| **Scope**             | POS/discount/refund controls, menus-with-prices, lot traceability, costing, full PWA workflows per `deferred-scope-register.md` `P11-FB-OPS-UI`. |
| **Existing evidence** | `0009` migration; `IMPL-009` accepted; `food-and-beverage.controller.ts`; PWA forms (partial).                                                   |
| **Dependencies**      | STEP-05, STEP-04; **IMPL-015/016** accepted (unchanged).                                                                                         |
| **Verification**      | API + PWA E2E on staging; isolation unchanged.                                                                                                   |
| **Blocks**            | **GATE-DSAMS** operational workflows.                                                                                                            |

### STEP-11 — Hospitality operational extension (`P09-HOSP-EXT`)

| Field                 | Content                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| **Objective**         | HTTP/PWA for deferred **P09** capabilities (rate plans, housekeeping, events, channels, etc.).        |
| **Scope**             | Per `BOMI-IMPL-012.md` gaps **H2–H10**; not D Sams configuration.                                     |
| **Existing evidence** | `0012_hospitality.sql`; `IMPL-012` accepted; read surfaces via `operational-read.controller.ts` only. |
| **Dependencies**      | STEP-10 pattern; platform auth/R2.                                                                    |
| **Verification**      | Domain isolation + API matrix.                                                                        |
| **Deferrable**        | Until after F&B pilot if owner prioritizes **GATE-DSAMS**.                                            |

### STEP-12 — Construction expansion (`P10-C4`–`C12`)

| Field                 | Content                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Objective**         | Approved **P10** construction capabilities beyond **IMPL-013** C1–C3 release.                                     |
| **Scope**             | Phased delivery per `deferred-scope-register.md` §1.A (C4→C12 dependency chain).                                  |
| **Existing evidence** | `0013_construction.sql`; `IMPL-013` accepted C1–C3 only.                                                          |
| **Dependencies**      | Finance/workflow/evidence runtime; often **STEP-04**, **STEP-10** patterns.                                       |
| **Verification**      | Per-slice migration + isolation + API evidence.                                                                   |
| **Note**              | One roadmap STEP; **multiple owner-scoped implementation packages** may be registered inside this STEP over time. |

### STEP-13 — AI runtime (`P12-AI-RUNTIME` + config UI)

| Field                 | Content                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------- |
| **Objective**         | Provider adapters and human-reviewed intelligence workflows beyond **IMPL-011** storage. |
| **Existing evidence** | `0011_ai_intelligence.sql`; `IMPL-011` accepted (no vendor calls).                       |
| **Dependencies**      | STEP-07, STEP-05, reliable operational records.                                          |
| **Verification**      | Citation enforcement; no autonomous posting.                                             |

### STEP-14 — Selective offline PWA (`PLAT-OFFLINE-SYNC`)

| Field                 | Content                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| **Objective**         | Offline capture/sync per **P16** / **P20 §6** where approved.                                  |
| **Existing evidence** | No service worker (`sw.js` **404** — `BOMI-IMPL-017-WP05-PRODUCTION-PWA-VERIFICATION-001.md`). |
| **Dependencies**      | STEP-10 operational PWA baseline; **STEP-04** for evidence photos.                             |
| **Verification**      | Playwright offline tests on supported OS; online-only rules for high-risk actions.             |

### STEP-15 — D Sams pilot gate (`GATE-DSAMS`)

| Field            | Content                                                                                                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Objective**    | First live-style F&B pilot per **DEC-006** / `P20 §5` — **configuration and operational readiness**, not a new IMPL number. |
| **Scope**        | Checklist in `deferred-scope-register.md` §4 (`GATE-DSAMS`).                                                                |
| **Dependencies** | STEP-03, STEP-02, STEP-04, STEP-10 minima; owner deployment approval.                                                       |
| **Verification** | Pilot runbook, parallel operation, opening stock discipline.                                                                |
| **Not implied**  | **GATE-PROD** or **C-18**-style package acceptance.                                                                         |

### STEP-16 — Production gate (`GATE-PROD`)

| Field            | Content                                                                                |
| ---------------- | -------------------------------------------------------------------------------------- |
| **Objective**    | Live client data and commercial operations per **DEC-023**.                            |
| **Dependencies** | STEP-08, STEP-09 (if enforcing limits), STEP-02, unresolved critical security cleared. |
| **Verification** | `P21 §9` readiness; restore drill; owner production directive.                         |

---

## What “BOMI complete” means (roadmap view)

| Layer                                           | Meaning                                                                                      | Current posture                                                                          |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Core platform (P20 Stages 1–3 kernel)**       | Multi-tenant org, permissions, workforce, workflow, finance, supply chain **in DB + server** | **Mostly implemented & accepted** IMPL-001–013                                           |
| **Platform operationalisation (P18/P16 slice)** | Auth session, core HTTP, business POST APIs, operational PWA, onboarding                     | **014–017 OWNER-ACCEPTED** (014 WP01 partial exception); **not production-certified**    |
| **Industry depth**                              | F&B / Hospitality / Construction **operational** surfaces                                    | **Partial** — DB accepted; HTTP/PWA gaps (`P11-FB-OPS-UI`, `P09-HOSP-EXT`, `P10-C4–C12`) |
| **Intelligence & reporting**                    | Reporting + AI **runtime**                                                                   | DB **accepted**; runtime **deferred**                                                    |
| **Security & integrity**                        | R9, RES, authority limits, evidence bytes                                                    | **Open residuals** — see audit §5                                                        |
| **Deployment readiness**                        | Staging, monitoring, backup, pilots, production gates                                        | **Not met** — `GATE-STAGING` / `GATE-DSAMS` / `GATE-PROD` open                           |

**BOMI is not described as production-ready** in this roadmap until **STEP-16** criteria and owner gates are met.

---

## STEP-01 status

| Field         | Value                                                                                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**    | **Technically complete** locally (8 Dec 2026); **owner-accepted** and **remote reconciled** when documentation commit is pushed with owner authorisation.             |
| **Artifacts** | `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md`; register updates; `BOMI-POST-IMPL-017-COMPLETION-AUDIT-001.md`; this roadmap; `BOMI-CONSOLIDATED-EXECUTION-PLAN-001.md`. |

## Stop

Await owner approval of consolidated execution plan and **push authorisation** for STEP-01. No application implementation or hosted operations until Workstream A is explicitly authorised.

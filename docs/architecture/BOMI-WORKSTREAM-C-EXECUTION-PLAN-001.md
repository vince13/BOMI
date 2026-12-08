# BOMI — Workstream C execution plan 001

**Date:** 8 December 2026.  
**Authority:** `BOMI-CONSOLIDATED-EXECUTION-PLAN-001.md` § Workstream C, `BOMI-PRODUCT-EXPERIENCE-DIRECTIVE-001.md`, `BOMI-FRONTEND-AUDIT-AND-BACKLOG-001.md`, accepted IMPL-001–017.  
**Status:** **Baseline for owner review** — Phase 4 implementation starts after owner approves §10 first package.

**Does not:** Renumber P00–P21, create P22, close R9/RES, or accept new IMPL packages without owner record.

---

## 1. Objective

Deliver **connected** core management operations: premium operational UX on the accepted kernel (IMPL-003–008, 010, 015–016, 017), replacing UUID-first flows with human journeys, while preserving tenant isolation, exact-node permissions, and audit/evidence boundaries.

**Not in scope for C alone:** Full industry depth (Workstream D), AI/offline (E), D Sams pilot config (F).

---

## 2. Business capabilities and user journeys

### 2.1 Operator / tenant administrator (post-provisioning)

| Journey | Outcome |
| ------- | ------- |
| Sign in (customer Auth) | Email session → authorised tenant list → workspace |
| Dashboard | Operational snapshot; links to modules with honest empty/denied states |
| Organisation / management | Staff visibility; invites (future slice); grants read |
| Workflow | Submit / approve tasks at scoped nodes |
| Finance / procurement / inventory | **Write** flows via `ApiForm` + entity pickers where grants exist |
| Evidence | Upload (R2 when configured), metadata list, annotations |
| Reporting | Read-only assurance views (IMPL-010) |
| Onboarding | IMPL-017 wizard after tenant exists |

### 2.2 Assurance operator (retained)

HS256 mint path for CI/staging — **not** the default customer workflow (`BOMI-LOGIN-CUSTOMER-AUTH-PATH-001.md`).

### 2.3 Customer identity and organisation provisioning (foundational)

End-to-end path (must not ship “open registration” without full chain):

1. Customer signs up (email/password) — Supabase  
2. Email verification — Supabase policy  
3. Customer signs in — Supabase JWT → existing `POST /api/session`  
4. **Provision** `user_accounts` row mapped to `sub` (server-side, idempotent)  
5. Create organisation **or** accept invitation — audited, no client-injected tenant admin  
6. `tenant_memberships` + scoped grants via grant administration rules  
7. Tenant context server-side (`bomi.tenant_id`, RLS) on every mutation  
8. Module activation + business records (legal entity, business, …)  
9. IMPL-017 onboarding for operational setup  
10. Subsequent sessions enforce same rules  

**Reconciliation:** Customer Auth UX was BL-03/04 (listed under B/C). Provisioning logic is **not** IMPL-017 complete for signup — treat as **C-PKG-01** foundation, not a new IMPL number unless owner registers one.

---

## 3. Platform reuse map

| Layer | Reuse |
| ----- | ----- |
| Auth session | `openAuthorisedSession`, `AuthGuard`, `POST /api/session` |
| Permissions | `requirePermission`, grant tables, `enforce_grant_administration` |
| HTTP | Existing Nest controllers + Zod (`@bomi/validation`) |
| PWA proxy | `/api/bomi/*`, httpOnly session |
| UI | `@bomi/ui`, `AppFrame`, `DataPanel`, `EntityPicker`, `ApiForm` |
| Evidence | `EvidenceUploadField` + R2 adapter |
| Onboarding | IMPL-017 services + PWA routes |
| Tests | Jest isolation, Playwright pattern from screenshot script |

---

## 4. P00–P21 / IMPL mapping (C scope)

| Roadmap | IMPL / artefact | C work |
| ------- | --------------- | ------ |
| P16 PWA | IMPL-016 | Complete shells → write UX |
| P18 APIs | IMPL-014, 015 | Expose remaining operational flows in PWA |
| P20 Stages 2–3 | IMPL-004–008 | Workforce, workflow, finance, procurement UX |
| P08 assurance | IMPL-006, 010 | Evidence + audit panels |
| Stage 1 org | IMPL-003, 017 | Provisioning + onboarding |
| P21 items 4–9 | Various | Read/write parity per domain |

**No change** to accepted IMPL-001–013 SQL semantics.

---

## 5. Backend, database, permissions (by domain)

| Domain | APIs (existing + extend) | DB | Permission examples |
| ------ | -------------------------- | -- | --------------------- |
| Identity | Session, tenant list, **new:** provision/link account | `user_accounts`, `tenant_memberships` | Membership only |
| Organisation | `organisation.controller` patterns | `legal_entities`, `businesses`, … | `shared.manage_organisation` |
| Workforce | IMPL-004 HTTP | workforce grants | `workforce.*` |
| Workflow | IMPL-005 | workflow grants | `workflow.submit/approve/read` |
| Finance | IMPL-007, 015 POST | finance grants | `finance.post`, etc. |
| Procurement / inventory | IMPL-008, 015 | module grants | exact-node |
| Evidence | Evidence controller | `evidence_objects` | `evidence.capture/read` |
| Audit | Audit read APIs | `audit_events` | `audit.read` |
| Onboarding | IMPL-017 | `onboarding_*` | `workflow.approve` (non-tenant rules) |

**Migrations:** Only via reviewed additive packages — **no** ad hoc hosted SQL by agents.

---

## 6. Frontend experiences (C-UX phases)

| Phase | Scope | Backlog |
| ----- | ----- | ------- |
| **C-UX-0** | Done (B) | BL-01–02, 06–07 |
| **C-UX-1** | **C-PKG-01** Customer Auth + tenant select | BL-03, BL-04 |
| **C-UX-2** | Entity pickers on write forms | BL-05, BL-09 |
| **C-UX-3** | Workflow operator depth | BL-08 extensions |
| **C-UX-4** | Finance/procurement E2E write | Requires grants + APIs |
| **C-UX-5** | Evidence download UI (optional) | New thin UI on `download-intent` |

Design: `BOMI-DESIGN-SYSTEM-SPEC-001.md`, premium SaaS per product directive.

---

## 7. Integration, audit, evidence, reporting

- **Evidence:** Attach where domain controllers already support `evidenceObjectId`; use existing upload field.  
- **Audit:** Append-only triggers — no client audit writes.  
- **Reporting:** Read-only consumption of IMPL-010 models.  
- **Email:** Resend ADR-009 for invites/verification (owner gate).

---

## 8. Testing and production verification criteria

| Layer | Requirement |
| ----- | ----------- |
| Unit / contract | Zod + controller specs unchanged pattern |
| DB | Disposable isolation; grant administration tests for new provision paths |
| API | `401`/`403` matrix for new routes |
| Browser | Playwright: customer login → tenant select → one module write/read |
| Production | Staged verification checklist per package; no UUID customer login |

---

## 9. Sequencing and owner gates

```mermaid
flowchart LR
  subgraph prereq [Prerequisites]
    A[C-PKG-01 Identity + provision]
  end
  subgraph parallel [May proceed in parallel with owner gates]
    B[Outbox worker hosted]
    C[Operational grants SQL]
    D[OTEL vendor]
  end
  subgraph core [Workstream C core]
    E[C-UX-2 Entity pickers]
    F[C-UX-4 Domain write E2E]
  end
  A --> E
  A --> F
  C --> F
```

| Gate | Owner action |
| ---- | ------------ |
| G-C1 | Approve C execution plan |
| G-C2 | Vercel + Supabase Auth env |
| G-C3 | Approve provisioning API semantics (no auto-superadmin) |
| G-C4 | Per-domain hosted grants SQL |
| G-C5 | Production verification sign-off per package |

---

## 10. Recommended first implementation package — **C-PKG-01**

**Name:** Customer identity, session bridge, and tenant discovery  
**Not registered as IMPL-018** until owner adds to `implementation-register.md`.

### Scope

- Enable Supabase customer login on Vercel (env-gated).  
- `POST /api/session` from Supabase JWT (existing contract).  
- Server endpoint: **list authorised tenants** for current user (membership-based labels).  
- PWA: customer `/login` without UUID fields; post-auth tenant picker.  
- Idempotent **account link** on first authenticated session (`user_accounts.supabase_user_id`).  
- **No** open self-service org creation without reviewed provisioning API.  
- Keep operator assurance path unchanged.

### Out of scope (C-PKG-01)

- Invitation email, role templates, auto-grants, IMPL-017 auto-start, registration `BOMI_REGISTRATION_ENABLED` without provision review.

### Acceptance criteria

| # | Criterion |
| - | --------- |
| 1 | Customer sign-in works on staging/prod when env set |
| 2 | Unauthenticated `/api/bomi/*` remains **401** |
| 3 | Tenant list shows only active memberships |
| 4 | No UUID paste on customer login |
| 5 | Disposable + production smoke documented |
| 6 | Operator path regression **PASS** |

### Dependencies

- Owner: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, Auth redirect URLs on Vercel.  
- Code: existing `CustomerLoginPanel`, `supabase-auth.server.ts` (extend, don’t fork auth).

---

## 11. Prerequisites vs concurrent work

| Genuine prerequisite | Concurrent (with gates) |
| -------------------- | ------------------------- |
| C-PKG-01 before customer-facing C-UX-2+ | Outbox worker (async notifications later) |
| Business org row before evidence scope pick | OTEL |
| Grants before finance write E2E | Backup drill |

---

## 12. Owner decisions required (consolidated)

1. Approve this plan and **C-PKG-01** scope.  
2. Authorise Supabase/Vercel Auth configuration.  
3. Define provisioning policy: invite-only vs owner-approved org create API.  
4. Authorise git commit of closure + C implementation work.  
5. Confirm whether evidence milestone acceptance is separate from C kickoff (recommended: **yes**).

---

## 13. Phase 4 execution note

**Implementation of C-PKG-01** is ready to begin locally after **G-C1** and **G-C2**. This document satisfies Phase 3 baseline; Phase 4 does not start in the same pass without owner acknowledgment of §10.

---

*DEC-024: design concurrent, implementation sequential. Workstream B evidence milestone does not substitute for C-PKG-01.*
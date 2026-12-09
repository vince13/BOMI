# BOMI — Workstream C-PKG-03 implementation report 001

**Date:** 9 December 2026 (UTC).  
**Package:** **C-PKG-03** — C-UX-3 workflow operator depth (BL-08 extensions).  
**Authority:** `BOMI-WORKSTREAM-C-EXECUTION-PLAN-001.md` §6 (**C-UX-3**), §8–§9 sequencing after C-PKG-02.  
**Depends on:** C-PKG-02 **provisionally accepted** (local); accepted IMPL-005 workflow HTTP; IMPL-016 operational PWA.

---

## 1. Scope and acceptance criteria

### In scope

- **BL-08:** Onboarding review and detail views show revision identity by **revision number**, not raw revision UUID columns; approve/reject/clarify use `EntityPicker` + `revisionsToOptions` (existing).
- **Workflow operator depth:** Human-readable task/decision/delegation tables; delegation create flow with member + **workflow.\*** permission pickers (no permission UUID typing).
- **Read API:** `GET /api/v1/operational/permissions/workflow-catalogue` — authenticated reference list (`permissions.code LIKE 'workflow.%'`); RLS/session unchanged.
- Automated unit, disposable-DB API (when enabled), and Playwright operational journey extensions.
- Restore `not-found.tsx` required for Next 15 production build integrity.

### Out of scope

- `WorkflowTaskActionForm` SearchPick migration (task picker remains internal SearchPick).
- C-UX-4 finance/procurement write E2E (**G-C4** hosted grants SQL).
- Hosted SQL, push, deploy, production verification.

### Acceptance criteria

| # | Criterion | Result |
| - | --------- | ------ |
| 1 | No operator UUID entry for workflow delegations or onboarding revision tables | **PASS** |
| 2 | Delegation POST uses existing `/api/bomi/workflow/delegations` contract | **PASS** |
| 3 | Workflow catalogue returns only `workflow.%` codes (session required) | **PASS** (code + test added; DB suite runs when `DATABASE_URL` set) |
| 4 | Build + typecheck | **PASS** |
| 5 | Unit: `permissionsToOptions` | **PASS** |
| 6 | Playwright operational (3 tests, mock API) | **PASS** |
| 7 | Production PWA deploy | **Not run** (unchanged gate) |

---

## 2. Implementation delivered

| Area | Change |
| ---- | ------ |
| **Backend** | `OperationalReadController.workflowPermissionCatalogue` — `GET api/v1/operational/permissions/workflow-catalogue` |
| **Workflow PWA** | `workflow/page.tsx` — label enrichment, `WorkflowDelegationForm` when `workflow.delegate` |
| **Delegation UI** | `WorkflowDelegationForm.tsx` — scope selects, `EntityPicker` for delegate + permission |
| **Labels** | `permissionsToOptions` in `entity-options.ts` |
| **Onboarding** | `onboarding/[id]/page.tsx` — drop `id` from submitted-revisions panel; `review/page.tsx` already omits raw id |
| **Tests** | `tests/web/permissions-to-options.spec.ts`; `business-control-food-http-database.spec.ts` catalogue assertion; `operational-pwa.spec.ts` delegation + auth redirect |
| **Build** | `apps/web/src/app/not-found.tsx` |
| **E2E config** | `playwright.operational.config.ts` — `BOMI_CUSTOMER_AUTH_ENABLED=false`; operator login `?mode=operator` |

**Database:** No migration. Read uses global `permissions` catalogue (reference data); writes use existing IMPL-005 delegation endpoints and grants.

---

## 3. User journeys

| Journey | Behaviour |
| ------- | ----------- |
| Workforce / workflow | Tasks and decisions show submitter/decider **names** when workforce members are readable |
| Delegate permission | Operator with `workflow.delegate` selects staff + `workflow.approve` (etc.) from catalogue, scope node, POST delegation |
| Onboarding detail | Submitted revisions listed by number/submitter/time — no id column |
| Onboarding review | Approve/reject/clarify via revision picker labels (`Revision N`) |

---

## 4. Security and tenant isolation

- Catalogue and workforce reads use existing `AuthGuard` + tenant session; no request-supplied tenant or actor.
- Delegation POST body fields match server DTO; server enforces `workflow.delegate` at scope (unchanged IMPL-005).
- Workflow catalogue is global permission **reference** data (codes only); grant checks remain on write paths.

---

## 5. Tests (executed)

| Command | Result |
| ------- | ------ |
| `pnpm --filter @bomi/web typecheck` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** (includes `/workflow`, `not-found`) |
| `pnpm test -- tests/web/entity-options.spec.ts tests/web/permissions-to-options.spec.ts` | **2/2 PASS** |
| `apps/web` `playwright.operational.config.ts` (3 tests, `PLAYWRIGHT_CHROME=chrome`) | **3/3 PASS** |
| `pnpm test -- apps/server/test/business-control-food-http-database.spec.ts` | **Skipped** (no `DATABASE_URL` in this environment); assertion present for CI/disposable PG |

---

## 6. Provisional acceptance (local)

**C-PKG-03** is **implemented locally** and recommended for **provisional acceptance** subject to this report and test evidence above. Production PWA deploy remains **pending** (same gate as C-PKG-02).

**C-PKG-02** remains **provisionally accepted** (`1b6b50d`); Local `main` is **3 commits ahead** of `origin/main` (`d440618`, `1b6b50d`, C-PKG-03); no push or deploy performed. Record HEAD with `git rev-parse --short HEAD` at acceptance time.

---

## 7. Consolidated production / owner approvals (unavoidable)

| Gate | Why still required | Blocks |
| ---- | ------------------ | ------ |
| **G-C5** + deploy authorisation | Vercel production cutover for C-PKG-02/03 PWA assets | Production browser evidence for entity pickers + workflow depth |
| **G-C4** hosted grants SQL | Exact-node write grants on hosted tenant | C-UX-4 finance/procurement E2E (next dependency-heavy package) |
| **Disposable/live PG in CI** | `business-control-food-http-database.spec.ts` | Automated proof of catalogue HTTP on real Nest+PG in agent environment |

Independent implementation of **C-UX-5** (evidence download UI) may proceed without G-C4; **C-UX-4** should not start production write verification until G-C4.

---

## 8. Programme residuals (unchanged)

**R9 OPEN**; **RES-1–8 OPEN**; **`authority_limits.enforcement = not_enforced`**; Workstream B open items (workers, OTEL, whole-B owner acceptance); BL-05 server `?q=` search **open**; C-PKG-02 deploy **pending**.

---

## 9. Next eligible package

Per execution plan §6–§9: **C-UX-4** (domain write E2E) after **G-C4**; parallel candidate **C-UX-5** (evidence download UI on existing download-intent API).
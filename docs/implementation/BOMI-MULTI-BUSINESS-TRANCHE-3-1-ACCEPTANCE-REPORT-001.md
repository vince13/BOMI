# BOMI Multi-Business Tranche 3.1 — Acceptance Report

**Date:** 30 December 2026  
**Scope:** BOMI monorepo, disposable Docker Postgres only  
**Hosted:** No migrations 0092/0093 applied; no deploy  

## Executive summary

Tranche 3.1 closes the **Model A activation** acceptance gate and **outbox worker** operating-context wiring. Disposable verification is **25/25 passing** (`pnpm test:multi-business-tranche3`). Several WP04 module areas and full browser PWA cross-tenant acceptance remain **documented deferrals**, not hidden green tests.

**Recommendation on 0092/0093 for hosted staging:** Ready for an **owner-only staging DDL decision** after review of the SQL deltas in `0021` / `0023` (Model A grant paths) — still **not applied** in this tranche.

---

## Gate results

| Gate | Work package | Result | Evidence |
|------|--------------|--------|----------|
| A | WP01 Model A E2E | **PASS** | `multi-business-tranche3-http-database.spec.ts` — strict `200` on `/onboarding/:id/activate`; deny case `403`; hierarchy + operating context + inventory scope |
| B | WP02 Worker context | **PASS (outbox)** | `OutboxJobWorker` + bootstrap use `runJobWithWorkerOperatingContext`; `multi-business-tranche31-outbox-worker.spec.ts` |
| B′ | WP02 Notification worker | **DEFERRED** | Commerce notifications: tenant/storefront role; no `operatingBusinessId` in `notification_get_context` payload — classify as commerce/system until order→business mapping is product-approved |
| C–D | Forms / Workforce lists | **PASS** | Tranche 3 gates (unchanged) |
| E | WP04 matrix backlog | **PARTIAL** | See matrix section |
| F | Group reporting drill-down | **PARTIAL** | Tranche 2 Scenario K + operating-list switch (L); dedicated drill-down API tests not added |
| G | Integrated PWA / cross-tenant | **PARTIAL** | Tranche 2 scenarios A–M (HTTP); no Playwright PWA suite in this tranche |

---

## WP01 — Model A activation (deterministic)

### Permission trace

| Step | Actor | Permission / rule |
|------|--------|-------------------|
| Create activation | Initiator | `shared.initiate_business_activation` (tenant) |
| Confirm owner | Initiator | Row owner match |
| Link onboarding | Initiator | Model A row |
| Submit onboarding | Initiator | `workflow.submit` |
| Approve | Reviewer | `workflow.approve` (tenant) |
| Activate session | Initiator **or** grant admin | `assertMayActivateOnboarding`: `access.manage_grants` **OR** (linked Model A + `shared.initiate_business_activation`) |
| Bootstrap template grants | Activator | `bomi.onboarding_activation` GUC + `onboarding_activation_grant_allowed` (approve **or** initiate via access grants) |
| Starter read grants | Initiator (self) | `bomi.model_a_starter_grants` GUC + `model_a_starter_self_grant_allowed` (RLS + trigger); codes **`inventory.read`**, **`workforce.read`** only |

### Starter grants (policy)

- **Purpose:** Let the initiating owner open **inventory** and **workforce** lists for the newly activated business in the PWA.
- **Not granted:** Module admin, `forms.read` (no grant table mapping; forms list is not permission-gated today), or bootstrap template privileges (those go to `bootstrapAdminUserAccountId`).
- **Scope:** Business node only; **read** catalogue codes only.

### SQL fixes (local / disposable; requires hosted review before apply)

- `0021_onboarding_activation_grants.sql` — initiate path uses **access** grants (not workflow helper); Model A starter self-grant function; `grant_write_allowed` OR branch.
- `0023_grant_provisioned_by_update_fix.sql` — restore `onboarding_activation_grant_allowed` + starter trigger path after provisioned_by patch.

### Application

- `onboarding-activation.ts` — `assertMayActivateOnboarding`, bootstrap savepoint around template grants.
- `business-activation.ts` — starter grants + Model A completion hook.

---

## WP02 — Worker execution paths

| Path | Wired | Notes |
|------|-------|-------|
| `startOutboxWorkerIfConfigured` | **Yes** | `JobContextRunner` + legacy system kinds without business payload |
| `OutboxJobWorker.processOne` | **Yes** | Injected runner |
| `NotificationWorker.runOnce` | **No** | Documented deferral (commerce/system) |
| AI workers | **No** | Deferred (separate role) |

Tests: helper isolation (Tranche 3 Gate B) + **OutboxJobWorker** integration (Tranche 3.1).

---

## WP04 — Module matrix (summary)

| Area | Status | Notes |
|------|--------|-------|
| Finance operational lists | Enforced (Tranche 2/3 via `readOperatingBusinessIdForLists`) | Mutations/posting/background: **defer** |
| Construction / Hospitality | **Defer** | Industry activations on onboarding only |
| Commerce / storefront | **Defer** | Tenant-scoped notification worker |
| Evidence | **Defer** | No evidence list on operational-read router in current matrix |

---

## WP05 — Integrated acceptance

Covered at **HTTP disposable** level by Tranche 2 + 3 suites (multi-tenant, operating header, group reporting with grant, Model B provision). **Not** claimed: full browser operating-context UX.

---

## Verification log

| Suite | Type | Result (30 Dec 2026) |
|-------|------|----------------------|
| `pnpm test:multi-business-tranche3` | Disposable DB + API | **25/25 pass** |
| Hosted staging | — | **Not run** (unauthorised) |

Test classes: unit (none added); disposable DB; API integration; worker execution (outbox); browser E2E (**none**).

---

## Remaining blockers / classifications

| ID | Item | Blocks activation? | Blocks staging 0092/0093? |
|----|------|--------------------|---------------------------|
| IMPL-014 / R9 | Broader R9 hardening | No (tenant isolation core paths tested) | Review only |
| WP04 Finance mutations | Posting/approval | No for Model A happy path | No |
| WP04 Evidence / Commerce | Module completeness | No | No |
| Notification worker GUC | Business-scoped commerce jobs | No | Product decision |
| PWA E2E | UX acceptance | No for API gates | No |

---

## Change controls observed

- No hosted DDL/DML, deploy, or git push in this mandate.
- No elevated RLS bypass for tests.
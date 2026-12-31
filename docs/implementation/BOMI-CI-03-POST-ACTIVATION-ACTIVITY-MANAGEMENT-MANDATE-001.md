# CI-03 — Post-activation registered activity management

**Mandate type:** Complete implementation mandate (design locked, acceptance gates explicit)  
**Date (UTC):** 2026-12-31  
**Status:** **AUTHORIZED TO IMPLEMENT** (staging-first; production promotion separate)  
**Programme:** Company identity & organisational lifecycle (`BOMI-COMPANY-IDENTITY-ACTIVITY-ONBOARDING-LIFECYCLE-INVESTIGATION-001.md`)  
**Prerequisite:** **MB-WP11 staging ACCEPTED** (`BOMI-MULTI-BUSINESS-MB-WP11-STAGING-CLOSURE-001.md`) — module eligibility enforcement and **industry module grant revocation** live on staging (`104d7c8…` / deploy `1ae3ae9…`).

---

## 1. Objective

Deliver **governed post-activation management** of **registered operating activities** (`industry_module_activations`) at business scope (and tenant-admin paths where already supported), including **withdraw (deactivate)**, **reactivate/add**, **impact preview**, **audit visibility**, and PWA surfaces consistent with existing organisation / access management patterns — **without** silently mutating historical permission grants.

---

## 2. Owner policy decisions (locked for CI-03)

| # | Decision | CI-03 behaviour |
|---|----------|-----------------|
| **P-1** | **Activity withdraw vs grants** | Withdrawing an activity makes its permission codes **ineligible immediately** for new grants/templates (existing WP11 `permission_not_eligible`). **Existing grants remain in place** with full history (`active` or `revoked`). **No auto-revoke, auto-delete, or silent status change** on grant rows when an activity is withdrawn. |
| **P-2** | **Remediating stale grants** | Operators use **explicit, audited revocation** — industry grants via `PATCH /api/v1/organisation/module-permission-grants/:id` (MB-WP11); access/module-access via existing revoke routes. UI must surface **ineligible-but-active** grants and link to revoke flows. |
| **P-3** | **MB-WP11 baseline** | Commerce operating isolation and cross-business denial **unchanged**. Eligibility flag default **on** (`BOMI_ENFORCE_MODULE_ELIGIBILITY`). |
| **P-4** | **Acme / hosted data** | **CI-07 / Track A** only — **not** in CI-03 scope. No staging DML to “fix” Acme activations under this mandate. |
| **P-5** | **Production** | **Separate owner authorization** for production deploy and any hosted remediation. |
| **P-6** | **Repository boundaries** | No changes to `DSams Oven & Table/` or `zList/`. |

---

## 3. Current baseline (do not re-litigate)

| Capability | State |
|------------|--------|
| Data model | `industry_module_activations`: `active` \| `withdrawn`; partial unique on active row per module/scope |
| List | `GET /api/v1/organisation/module-activations` (RLS, tenant member) |
| Add | `POST /api/v1/organisation/module-activations` — tenant-scoped `access.manage_grants` only |
| Withdraw | **Missing** — schema + RLS allow UPDATE; no HTTP route |
| Eligibility | `module-eligibility.ts` — `activeIndustryModulesAtBusiness`, grant/template asserts |
| Industry grant revoke | `PATCH …/module-permission-grants/:id` — `requireAccessManageGrants`, idempotent |
| PWA | `/management/access` lists activations for grant filtering only; **no** activity admin UI |

---

## 4. Work packages

### WP01 — Withdraw / reactivate API contract

**Investigate** insert/reactivate semantics vs partial unique index before implementation.

| Method | Path | Body | Authorization |
|--------|------|------|---------------|
| `PATCH` | `/api/v1/organisation/module-activations/:id` | `{ "status": "withdrawn" }` | Grant-admin equivalent at activation scope **or** locked policy below |
| `PATCH` | same | `{ "status": "active" }` | Reactivate (idempotent if already active) |

**Requirements:**

1. Authenticated tenant session; activation row must belong to caller tenant.
2. **Authorize** using established patterns — minimum: `requireAccessManageGrants` at the activation’s `(scope_type, scope_id)` **or** tenant-scoped `access.manage_grants` when scope is tenant-wide. Document chosen matrix in implementation report.
3. **Never DELETE** activation rows.
4. **Idempotent** withdraw/reactivate (safe repeats; clear response shape).
5. **Operating-business enforcement** where business-scoped: caller must not withdraw/reactivate another business’s row without authority.
6. **Audit:** rely on `industry_module_activations_audit` → `audit_events`; include actor and status transition in API response metadata where consistent with other organisation mutations.
7. Preserve existing **POST add** behaviour; extend validation if reactivate conflicts with unique index.

**Out of scope:** Changing eligibility engine semantics beyond “withdrawn module excluded from active set.”

### WP02 — Impact preview (read-only)

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/v1/organisation/module-activations/impact-preview` | Query params: proposed `scopeType`, `scopeId`, optional `withdrawModuleCode` or hypothetical module set |

**Returns (minimum):**

- Current active modules at scope.
- After proposed withdraw: modules that would remain active.
- **Counts** (and optionally capped lists) of grants that would become **ineligible** under WP11 rules but remain **`active`** — segmented by grant table family (industry vs access vs module-access) without leaking cross-tenant data.
- **No mutations** in preview.

Requires same read authorization as activity list for the scope (grant admin or dedicated read duty — prefer reusing grant-admin read where `/management/access` already operates).

### WP03 — PWA: registered activities management

**Placement:** Extend existing organisation management experience — **`/management/access`** and/or new **`/management/business`** subsection **Registered activities** (investigation recommendation). **Do not** create a disconnected admin product.

**UX:**

- List activations for **operating business** (and tenant-admin view if authorized).
- **Add** activity (reuse POST or scoped variant per WP01 auth decision).
- **Withdraw** with deliberate confirmation; show **impact preview** before confirm.
- After withdraw: show **warning banner** for ineligible-but-active grants with links to existing revoke controls (industry + access grants tables).
- Distinguish copy: **registered activities** vs **user permissions** (investigation §8).
- Optional (same mandate if low cost): filter Industries nav items to **intersection** of user permissions **and** business active modules — behind flag or explicit sub-task; if deferred, document in report as **CI-03.1**.

### WP04 — Tests and regression

| Scenario | Expected |
|----------|----------|
| Authorized withdraw active module @ business | **200**; row `withdrawn`; audit event |
| New grant for withdrawn module code | **400** `permission_not_eligible` |
| Existing active industry grant after withdraw | Row **still active**; effective permission behaviour per WP11 (ineligible modules must not authorize **new** operations; document exact `requirePermission` interaction in tests) |
| Explicit revoke of ineligible industry grant | **200** via module-permission-grants PATCH |
| Unauthorized withdraw | **403** |
| Cross-tenant / wrong business | **404** or non-disclosing denial |
| Idempotent withdraw / reactivate | Documented **200** responses |
| Impact preview | Matches grant counts; no side effects |
| MB-WP11 tranche3 + module-eligibility | **No regression** |
| Existing POST module-activations | **No regression** |
| Industry grant revoke suite | **No regression** |

Use **disposable** DB tests; add HTTP integration spec to an appropriate `pnpm test` script entry.

### WP05 — Staging acceptance (before production)

1. Deploy to staging via approved release process (not production).
2. On disposable or designated staging business: add → withdraw → verify eligibility rejection → verify grant row still present → revoke grant via API → verify effective permissions.
3. Confirm Acme **unchanged** unless separate Track A mandate.
4. Implementation report with commit SHA, Render/Vercel buildCommit, test counts, API matrix.

---

## 5. Permissions and migrations

| Item | CI-03 default |
|------|----------------|
| New permission codes | **Optional.** Prefer **`access.manage_grants`** at scope + operating-context rules unless investigation duty `shared.manage_business_activities` is seeded in a **small, reversible migration**. If seeded, document rollback. |
| RLS | Reuse member + grant-admin paths; add policy tests for UPDATE via app session only. |
| Migrations | **Only if** new permissions or CHECK constraints required; justify in report. |

---

## 6. Acceptance gates (staging)

CI-03 is **ACCEPTED** on staging only when **all** are true:

| Gate | Criterion |
|------|-----------|
| G-1 | Withdraw + reactivate API implemented with audit and idempotency |
| G-2 | Impact preview available to authorized users |
| G-3 | PWA supports list / add / withdraw with confirmation and preview |
| G-4 | **P-1 verified:** withdraw does **not** auto-change grant rows |
| G-5 | **P-2 verified:** ineligible grants visible; revoke path exercised in tests |
| G-6 | Automated suite green (CI-03 specs + tranche3 + module-eligibility) |
| G-7 | MB-WP11 commerce isolation re-spot-checked (cross storefront / orders) |
| G-8 | Documentation: implementation report + update investigation §17 row for CI-03 |
| G-9 | Production | **Not required** for ACCEPTED staging |

---

## 7. Authorization boundaries

**Authorized:** Local implementation, migrations (staging-applied only), staging deploy preparation, staging verification, docs in `docs/implementation/`.

**Not authorized:** Production deploy; Acme activity correction; bulk grant cleanup; disabling RLS/triggers/eligibility; changes to D Sams repo folder or `zList/`.

---

## 8. Delivery discipline

**Investigate → design → implement → test → fix → retest → commit → staging release → verify → close.**

Single coordinated work package; do not stop at design-only output.

**Expected outcome:** Business operators with appropriate authority can **withdraw and reactivate** registered activities with **preview and audit**, **ineligible permissions blocked at grant time**, **historical grants preserved**, and **explicit revocation** for cleanup — on staging, with production promotion remaining a separate decision.

---

## 9. References

- Investigation: `BOMI-COMPANY-IDENTITY-ACTIVITY-ONBOARDING-LIFECYCLE-INVESTIGATION-001.md` (§8, §14 CI-03, §15 gates)  
- MB-WP11 closure: `BOMI-MULTI-BUSINESS-MB-WP11-STAGING-CLOSURE-001.md`  
- Eligibility: `apps/server/src/modules/organisation/application/module-eligibility.ts`  
- Activations API: `organisation.controller.ts` `module-activations`  
- Industry revoke: `revoke-module-permission-grant.ts`

---

*Issued following MB-WP11 staging ACCEPTED and owner direction on grant preservation vs eligibility.*
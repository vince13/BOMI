# BOMI-IMPL-017 WP02 — Tenant Reviewer Enforcement Assessment 001

**Date:** 6 December 2026. **Assessment only; no implementation/remediation.** No code/schema/migration/policy/function/permission/RLS/test/accepted-record change. No shared/live/hosted SQL. No D Sams, Git, infrastructure.

**WP01 accepted unchanged. WP02 IMPLEMENTED — NOT YET OWNER-ACCEPTED; NOT ACCEPTED. No WP03/WP04. No `BOMI-IMPL-018`. No scope change. R9 OPEN; RES-1–RES-8 OPEN; R2/RES-2 open; `authority_limits.enforcement=not_enforced`.**

## Recommendation

**REQUIRES ADDITIVE DATABASE CHANGE.**

The approved tenant-level reviewer model cannot be enforced consistently at application + PostgreSQL levels **without changing existing permission representation, triggers, and RLS.** Actual finding: **`workflow.approve` cannot currently be stored in `access_permission_grants`; that table accepts only `access.manage_grants`.** `workflow_permission_grants` accepts `workflow.approve` but **not `scope_type='tenant'`.** `access_permission_grants` with `scope_type='tenant'`, `scope_id=null` supports tenant, **but not `workflow.approve`.**

No `onboarding.*`. No `access.manage_grants` substitute for review. No silent change. WP01 accepted not rewritten.

## 1. Review scope + date

AuthGuard, `openAuthorisedSession`, `@append-only`, audit, RLS, membership, workflow, WP01, WP02. No implementation.

## 2. Files + objects inspected

**Owner/scope/review:** `BOMI-IMPL-017-WP02-OWNER-DECISIONS-001.md`, `BOMI-IMPL-017-WP02-OWNER-DECISION-BRIEF-001.md`, `BOMI-IMPL-017-WP02-REMEDIATION-PLAN-001.md`, `BOMI-IMPL-017-WP02-ACCEPTANCE-REVIEW-001.md`, `BOMI-IMPL-017-WP02.md`, `BOMI-IMPL-017-WP01.md`, `BOMI-IMPL-017.md`, `implementation-register.md`, `approval-register.md`.

**Application:** `apps/server/src/api/onboarding.controller.ts` (`POST :id/approve`, `@reject`, `@request-clarification`, `@POST :id/reviews`); `apps/server/src/modules/onboarding/application/onboarding.ts` (`submitOnboardingReview`, `currentActor`, `getSessionScope`, `REVIEWABLE`, `@requirePermission`, `@append-only`); `apps/server/src/modules/organisation/application/require-permission.ts` (`@requirePermission`, `@PermissionGrantTable`, `@access_permission_grants`, `@workflow_permission_grants`, scope, membership); `apps/server/src/infrastructure/authentication/auth.guard.ts`, `authorised-session.ts`, `authorised-request-runner.ts`, `database-pool.ts`; `apps/server/src/api/zod-validation.pipe.ts`, `api-exception.filter.ts`.

**Validation:** `packages/validation/src/onboarding.ts` (`@onboardingReviewCreateSchema`, `@onboardingReviewActionSchema`, `.strict`, no `@reviewer`, no tenant, no owner).

**WP01 DB:** `database/migrations/0015_onboarding_foundation.sql` (`@onboarding_reviews`, `@enforce_onboarding_review`, `@reject_onboarding_mutation`, `@onboarding_scope_ok`, `@append-only`, `@kind='submitted'`, no-self, membership, `@workflow_permission_grants`, `workflow.approve`, `@organisation_scope_exists`, `@append_audit_event`, `@record_organisation_change`); `database/policies/015_onboarding_rls.sql` (`@onboarding_reviews`, RLS, FORCE, `bomi_app`, tenant, membership, no `PUBLIC`, append-only).

**Permission baseline:** `database/migrations/0005_workflow.sql` (`@workflow_permission_grants`, `workflow.approve`, `workflow.submit`, `@reject_invalid_workflow_permission`, `@bomi.current_actor_holds_workflow_permission`, append-only, workflow); `database/migrations/0006_grant_administration.sql` (`@access_permission_grants`, `access.manage_grants`, `@enforce_grant_administration`, `@current_actor_holds_grant_administration`, `@grant_write_allowed`, tenant, no-self); `database/policies/005_workflow_rls.sql`, `006_grant_administration_rls.sql`, `001_rls_tenant_isolation.sql`, `002_organisation_rls.sql`, `003_evidence_audit_rls.sql`; `database/migrations/0001_tenant_foundation.sql`, `0002_organisation_hierarchy.sql`, `0003_evidence_audit_foundation.sql`; `database/prisma/schema.prisma`.

## 3. Current application-level enforcement

AuthGuard + `openAuthorisedSession` + `bomi_app`. Server `@bomi.current_tenant_id`, `@bomi.current_user_account_id`, `set_config(...,true)`, `SET LOCAL ROLE bomi_app`, `@rollback`. Actor/tenant server-derived. No client `reviewer`, tenant, owner. Strict validation. No-self `reviewer=current actor`, `reviewer != submitted_by`, `reviewer != session.owner`. Active membership. `@kind='submitted'`. Scope `@organisation_scope_exists`. Reviewable status. `@append-only` insert. No activation. No canonical.

### Actual `@requirePermission`

`@requirePermission` checks table, permission code, `@scope_type`, `@scope_id IS NOT DISTINCT FROM`, `@status='active'`, `@tenant`, current actor. Fail-closed; DB still `@RLS`. `@PermissionGrantTable` includes `@access_permission_grants`, `@workflow_permission_grants`.

### Actual onboarding `workflow.approve` usage

`submitOnboardingReview`: **`@scope_type !== 'tenant'`** only. Then `@requirePermission(@workflow_permission_grants, workflow.approve, scope, scopeId)`. **No `@workflow.approve` check for `@scope_type='tenant'.`** No-self + membership + `@organisation_scope_exists`. No `onboarding.*`.

## 4. Current PostgreSQL-level enforcement

**RLS:** `@onboarding_reviews`, RLS, FORCE, `bomi_app`, no `PUBLIC`, no `@DELETE`, no `@UPDATE`, append-only. `@onboarding_reviews_insert`: `@membership`, tenant, `@organisation_scope_exists`, `@kind='submitted'`, no-self, `@append-only`. `@onboarding_reviews_select`: `@membership`, tenant, `@organisation_scope_exists`.

**`@enforce_onboarding_review`:** `CURRENT_USER='bomi_app'`, server reviewer, `@kind='submitted'`, `@membership`, `@organisation_scope_exists`, no-self. Workflow permission: **`CURRENT_USER='bomi_app' AND session_scope_type <> 'tenant' AND NOT workflow.approve...`**. **No `@workflow.approve` for `@scope_type='tenant'`.** No `@access_permission_grants` check. No `access.manage_grants`. No `onboarding.*`.

**`@workflow_permission_grants`:** `@workflow.approve`, `@membership`, `@tenant`, `@append-only`, exact-node. `@reject_invalid_workflow_permission` `@workflow.*`. **`@scope_type` excludes `@tenant`; `@scope_id NOT NULL`.** `@workflow_permission_grants_select` `@membership`.

**`@access_permission_grants`:** `@tenant` + null, `@membership`, `@append-only`, exact-node, no-self grant. **`@enforce_grant_administration`: `permission_code IS DISTINCT FROM 'access.manage_grants'` reject. Only `access.manage_grants`.** `@current_actor_holds_grant_administration('access.manage_grants')`. `@workflow.approve` impossible.

**Audit/append-only:** `@append-only` `@onboarding_reviews`, `@record_organisation_change`, `@append_audit_event`, `@reject_direct_audit_insert`. `@append-only` audit.

## 5. Enforced vs assumed + bypass

### Enforced today

- `@AuthGuard`, `openAuthorisedSession`, `@append-only`, `@RLS`, `@bomi_app`.
- Tenant + active `@membership`, `@organisation_scope_exists`.
- No-self (`@submitted_by`, `@owner`, server actor).
- `@kind='submitted'`, `@append-only`, no `@DELETE`, no `@UPDATE`, `@append-only`.
- Non-tenant `workflow.approve` at exact node (service + DB).
- `@append-only`, no `@PUBLIC`, `@RLS`, `@FORCE`.

### Not enforced today

- `@tenant` `workflow.approve`.
- `@workflow_permission_grants` `@tenant`.
- `@access_permission_grants` `workflow.approve`.
- DB-level `workflow.approve` for `@tenant`.
- Any rule making explicit `@tenant` authority equal to ordinary `@membership`.
- Separate `@tenant` reviewer grant independent of `@access.manage_grants`.

### Bypass paths

- Direct `@bomi_app` `@onboarding_reviews` insert for `@scope_type='tenant'` passes current RLS + `@enforce_onboarding_review` if no-self + `@membership` + `@organisation_scope_exists`. **Bypasses application `@requirePermission`.** Currently no required DB `workflow.approve`, so direct DB insert succeeds.
- `@access.manage_grants` `@tenant` holder is **not automatically** `workflow.approve`, and `workflow.approve` **cannot currently be stored** `@access_permission_grants`. No silent bypass there, but no representation.
- `@workflow.approve` `@tenant` grant currently impossible; non-tenant node grant doesn't apply to `@tenant`.

## 6. Can approved model work without changing accepted WP01 schema/policies/functions/permissions?

**No.** Reusing `workflow.approve` + `@access_permission_grants`,`@tenant`,null + `@requirePermission` cannot produce a granted row. Current `@access_permission_grants` rejects `@workflow.approve`. `@workflow_permission_grants`,`@tenant` can't grant `@workflow.approve`. App-only would leave **DB-level direct `@bomi_app` `@onboarding_reviews` insert**. Approved requires app + DB.

## 7. Smallest technically sound solution (proposed only; not implemented)

Minimal additive change; no `onboarding.*`; no new parallel permission;

1. Reuse `workflow.approve`.
2. Extend `@workflow_permission_grants` additive `@scope_type` with `@tenant` + `@scope_id NULL` only for `@workflow.approve` (or a dedicated tenant reviewer grant; not `onboarding.*`). Keep `@membership`,`@append-only`, no `@access.manage_grants`.
3. `@bomi.current_actor_holds_workflow_permission`: match `@tenant`,null `@workflow.approve`.
4. WP01 `@enforce_onboarding_review`: `@scope_type='tenant'` also `@workflow.approve`. no-self.
5. RLS `@onboarding_reviews` `@tenant`,`@membership`.
6. `@requirePermission` `@workflow_permission_grants`,`@workflow.approve`,`@tenant`,null.
7. no `@access_permission_grants`,`@access.manage_grants`,

### Proposed DB design

- migration `@workflow_permission_grants`,`@append-only`,`@tenant`,`@workflow.approve`.
- `@reject_invalid_workflow_permission`.
- `@bomi.current_actor_holds_workflow_permission`.
- `@enforce_workflow_write`.
- `@enforce_onboarding_review`.
- RLS `@workflow_permission_grants`,`@onboarding_reviews`,`@append-only`.
-

### Conflict

Tenant `@workflow.approve` and node `@workflow.approve` are distinct; tenant is not inherited from node; `@membership` alone insufficient; no `@access.manage_grants`. Holding both must not silently widen. `@append-only`,`@RLS`.

## 8. Separate owner approval

`REQUIRES ADDITIVE DATABASE CHANGE`. Owner approve proposed change. Not applied.

- schema `@workflow_permission_grants`,`@tenant`,`@append-only`,`@workflow.approve`.
- functions `@bomi.current_actor_holds_workflow_permission`,`@reject_invalid_workflow_permission`,`@enforce_workflow_write`,`@enforce_onboarding_review`.
- RLS `@workflow_permission_grants`,`@onboarding_reviews`.
- no `onboarding.*`,`@access.manage_grants`,`@authority`.
- WP01 accepted unchanged unless explicitly owner-approved + WP01 `@migration` reopening decision`.

## 9. Independent security review + verification evidence

Required independent security review. No ``.

- `@append-only`,`@RLS`,`@FORCE`, no `@PUBLIC`,`@bomi_app`, no-self, `@membership`,`@tenant`.
- `@append-only` reviews; `@append-only` audit; `@kind='submitted'`.
- `@reject_direct_audit_insert`.

### Evidence required

Negative direct-`@bomi_app` `@onboarding_reviews` insert `@tenant`, no `@workflow.approve`.

### Residuals

**R9 OPEN; RES-1–RES-8 OPEN; R2/RES-2 open.** `@pg_trigger_depth`,`@RES8`,`@SET LOCAL ROLE bomi_app`,`@set_config(...,true)`,`@Supabase`,`@Supavisor`,`@PgBouncer`,`@RLS`. no hosted.

## 10. Verification performed + limits

Repository inspection only. No SQL shared/live.

**REQUIRES ADDITIVE DATABASE CHANGE.** WP01 accepted. WP02 not accepted.

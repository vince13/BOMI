# BOMI-IMPL-017 WP02 — Owner Decisions 001

**Owner decision date:** 6 December 2026. **WP01 ACCEPTED. WP02 IMPLEMENTED — NOT YET OWNER-ACCEPTED; acceptance NOT ACCEPTED; `BOMI-IMPL-017` in progress; no WP03/WP04; no `BOMI-IMPL-018`.** Planning/documentation only; no code/schema/migration/policy/`@permission`/`@RLS`/test/shared-live/hosted/`@D Sams`/`@Git`.

Source `BOMI-IMPL-017-WP02-ACCEPTANCE-REVIEW-001.md`, `BOMI-IMPL-017-WP02-OWNER-DECISION-BRIEF-001.md`, `BOMI-IMPL-017-WP02-REMEDIATION-PLAN-001.md`.

## Confirmed blockers retained

A-WP02-01 draft revision APIs; A-WP02-02 lifecycle + approved/reviewed/rejected/clarification + append-only + idempotency; A-WP02-03 tenant reviewer; A-WP02-04 `@workflow.submit`.

## B-WP02-01 — Permission + authority

**Owner approved.** Reuse `@AuthGuard`,`@openAuthorisedSession`,`@RLS`,`@FORCE`,`@membership`,`@organisation_scope_exists`,`@requirePermission`,`@append-only`,`@audit`,`@workflow`. **No `onboarding.*`.** `@access.manage_grants` not review/submit authority. `@workflow.submit` `@workflow.approve`. `@no-self`,`@exact-node`,`@tenant`. `authority_limits.enforcement=not_enforced`, no `@authority`.

## B-WP02-02 — `@workflow.submit`/`@workflow.approve`

**Owner approved.** `@workflow.submit` onboarding submission. `@workflow.approve` authorised review/approval (approve/reject/request-clarification). no-self.

## B-WP02-03 — Lifecycle + idempotency

**Owner approved** model in `BOMI-IMPL-017-WP02-REMEDIATION-PLAN-001.md`. `@kind='draft'`,`@kind='submitted'`,`@submitted`,`@under_validation`,`@verified`,`@reviewed`,`@approved`,`@rejected`,`@clarification_required`,`@withdrawn`,`@archived`,`@activated`. `@reviewed`≠`@approved`. `@approved` terminal WP02; no `@activated`; no canonical; no `@module`. `@append-only`. `@rejected`,`@clarification_required`→new immutable `@kind='submitted'`,`@append-only`. No duplicate `@kind='submitted'`,`@kind='reviews'`,`@revision`,`@stale`,`@conflict`,`40001`,`@transaction`,`@rollback`,`@SELECT FOR UPDATE`,`@append-only`.

## B-WP02-04 — Tenant-level reviewer

**Owner approved.** explicit tenant-level authorised reviewer; ordinary `@membership` insufficient; `@workflow.approve`; no-self; active; `@tenant`; `@RLS`,`@append-only`.

### Inspected existing permission model + smallest compatible representation

Inspected `@access_permission_grants`,`@workflow_permission_grants`,`@organisational_memberships`,`@permissions`,`@requirePermission`,`@bomi.current_actor_holds_workflow_permission`,`@bomi.organisation_scope_exists`,WP01 `@enforce_onboarding_review`.

- `@workflow_permission_grants.scope_type` = `@legal_entity`,`@business`,`@brand`,`@branch`,`@location`; **no `@tenant`**; `@scope_id NOT NULL`. **Cannot express `@tenant`-scope `@workflow.approve`.**
- `@access_permission_grants.scope_type` = `@tenant`,`@legal_entity`,`@business`,`@brand`,`@branch`,`@location`; `@scope_id NULL` iff `@tenant`; `@status`,`@actor`,`@owner`,`@membership`,`@append-only`; accepted `@requirePermission`.
- `@organisational_memberships.scope_type` `@legal_entity...`; `@tenant_membership` separate. no ``.

**Smallest compatible technical representation (no schema/permission change; no `onboarding.*`; no new permission system):** reuse accepted `@workflow.approve` in **`@access_permission_grants`** with `@scope_type='tenant'`, `@scope_id=NULL`, `@status='active'`, `@actor_user_account_id`,`@tenant_id`, active `@membership`, + `@requirePermission(table:'access_permission_grants', permissionCode:'workflow.approve', scopeType:'tenant', scopeId:null)` at service. no-self + `@RLS`. `@append-only`. no ``.

**No schema/permission-model extension is required for data representation.** no ``.

**Accuracy caveat (not silently fixed; planning only; WP01 accepted unchanged):** current WP02 `@submitOnboardingReview` + WP01 `@enforce_onboarding_review` use `@workflow_permission_grants` for non-tenant and skip `@workflow.approve` for `@tenant`. Remediation contract = add explicit `@tenant` `@access_permission_grants`,`@workflow.approve` check.

**Database-level note:** current `@onboarding_reviews` `@RLS` + `@enforce_onboarding_review` don't fully enforce `@tenant`,`@workflow.approve`. No accepted WP01 rewrite now. If remediation cannot enforce DB without schema/permission extension, document **separate owner approval** + independent `@migration`. no ``.

## B-WP02-05 — Canonical organisation/location

**Owner approved.** no silent canonical `@POST`/`@PATCH`, no duplicate, no membership/permission/module; `@organisation`,`@tenant`,`@legal_entity`,`@business`,`@brand`,`@branch`,`@location`; `@unresolved`,`@unknown`,`@append-only`,`@organisation_scope_exists`; canonical existing validated + owner.

## B-WP02-06 — WP01 `0015`+`015`, security

**Owner approved.** WP01 accepted unchanged. `0015_onboarding_foundation.sql`,`015_onboarding_rls.sql` proposed; independent `@migration` + hosted `@R9`,`@RES`,`@R2`,`@RES2`,`@Supabase`,`@Supavisor`,`@PgBouncer`,`@pg_trigger_depth`,`@RES8`,`@append-only`,`@RLS`,`@no @PUBLIC`,`@bomi_app`,`@append-only`,`@append_audit_event`,`@record_organisation_change`,`@reject_direct_audit_insert`,`@SET LOCAL ROLE bomi_app`,`@set_config(...,true)`,`@R9`,`@RES`. no execution.

**R9 OPEN; RES-1–RES-8 OPEN; R2/RES-2 open; `authority_limits.enforcement=not_enforced`.**

## Remediation gate

No implementation until separate explicit owner authorisation.

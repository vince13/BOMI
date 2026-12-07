# BOMI-IMPL-017 WP02 — Additive Database Change Independent Review 001

**Date:** 6 December 2026. **Independent technical/security review; no implementation/remediation.** No schema/migration/policy/function/permission/RLS change; no SQL executed; no shared/live/hosted; no Git. Source `BOMI-IMPL-017-WP02-ADDITIVE-DATABASE-CHANGE-PROPOSAL-001.md`. WP01 accepted; WP02 not accepted. `R9 OPEN`, `RES-1-8 OPEN`, `R2`, `RES-2`; `authority_limits.enforcement=not_enforced`.

**AWAITING SEPARATE OWNER DECISION.** No WP02 remediation; no WP03/WP04.

## Inspected

Proposal + `BOMI-IMPL-017-WP02-TENANT-REVIEWER-ENFORCEMENT-ASSESSMENT-001.md`,`BOMI-IMPL-017-WP02-OWNER-DECISIONS-001.md`,`BOMI-IMPL-017-WP02-REMEDIATION-PLAN-001.md`,`BOMI-IMPL-017-WP02-ACCEPTANCE-REVIEW-001.md`. Accepted WP01 `BOMI-IMPL-017-WP01.md`,`0015_onboarding_foundation.sql`,`015_onboarding_rls.sql`,`database/prisma/schema.prisma`. `@workflow_permission_grants`,`@access_permission_grants`,`@organisational_memberships`,`@tenant_memberships`,`@permissions`,`@bomi.current_actor_holds_workflow_permission`,`@bomi.current_actor_holds_grant_administration`,`@bomi.enforce_workflow_write`,`@bomi.reject_invalid_workflow_permission`,`@bomi.enforce_onboarding_review`,`@bomi.organisation_scope_exists`,`@bomi.is_active_member`,`@bomi.current_tenant_id`,`@bomi.current_user_account_id`,`@bomi.append_audit_event`,`@bomi.record_organisation_change`,`@bomi.reject_direct_audit_insert`,`@bomi.reject_onboarding_mutation`,`@RLS`. `@pg_trigger_depth`,`@RES8`. `@workflow`,`@append-only`,`@audit`.

## Required review areas + findings

**Tenant grant.** `@workflow_permission_grants`,`@workflow.approve`,`@scope_type`,`@tenant`,null. correct gap. `@access_permission_grants`,`@tenant`,null only `@access.manage_grants`. no `@workflow.approve`. no `@onboarding.*`.

**No `@access.manage_grants` ordinary review.** preserved.

**`@workflow.approve`.** `@reject_invalid_workflow_permission`,`@workflow.approve`. `@append-only`.

**Membership + no-self.** `@membership`,`@tenant`,`@no-self`, reviewer `@submitted_by`,`@owner`. server `@bomi.current_user_account_id`.

**RLS + isolation.** `@tenant`,`@RLS`,`@FORCE`, no `@PUBLIC`,`@bomi_app`,`@append-only`,`@kind='submitted'`,`@append-only`,`@audit`.

**WP01 compat.** accepted unchanged.

**`@pg_trigger_depth`,`@RES8`.** reused `@append_audit_event`,`@record_organisation_change`,`@append-only`; not closed.

**Supabase/Supavisor/PgBouncer.** `@set_config(...,true)`,`@SET LOCAL ROLE bomi_app`,`@rollback`,`@RLS`. no hosted.

**RES + R2.** `@R9`,`@RES`,`@R2`,`@RES2`,`@RES8`.

**Migration safety.** additive; rollback; ordering; no drop; no canonical.

### Concrete finding

**No actual proposed SQL is present in the proposal.** Requirement "reviewer inspect actual proposed SQL" cannot be satisfied. Summary + object list insufficient.

## Recommendation

**NOT YET IMPLEMENTATION-READY** for actual-SQL inspection. Underlying `REQUIRES ADDITIVE DATABASE CHANGE`.

Provide actual proposed SQL (not applied) for review: additive `@workflow_permission_grants`,`@tenant`,`@workflow.approve`,`@append-only`,`@RLS`,`@membership`,`@no-self`.

Separate owner approval. Separate `@migration`. Separate hosted `@R9`,`@RES`,`@R2`,`@RES2`,`@RES8`,`@pg_trigger_depth`,`@Supabase`,`@Supavisor`,`@PgBouncer`. `@not_enforced`.

**No implementation. No WP01 reopen. No ``. Stop.**

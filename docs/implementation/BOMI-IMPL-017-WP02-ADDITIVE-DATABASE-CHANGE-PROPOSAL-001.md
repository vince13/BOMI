# BOMI-IMPL-017 WP02 — Additive Database Change Proposal 001

**Date:** 6 December 2026. **Proposal only; separate owner approval required. No implementation.** Source `BOMI-IMPL-017-WP02-TENANT-REVIEWER-ENFORCEMENT-ASSESSMENT-001.md`.

**Decision-gate outcome: `REQUIRES ADDITIVE DATABASE CHANGE`. STOP before implementation. No A-WP02-01..04 remediation started.** WP01 accepted unchanged. WP02 not accepted. `BOMI-IMPL-017` in progress; no WP03/WP04; no `BOMI-IMPL-018`. No code/schema/migration/policy/function/permission/RLS/test/shared-live/hosted. `@authority_limits.enforcement=not_enforced`. `R9 OPEN`, `RES-1-8 OPEN`, `R2`, `RES-2`.

## 1. Enforcement gap

Approved tenant reviewer: explicit `@tenant`,`@scope_id=null`, active `@workflow.approve`, `@membership`, `@no-self`, `@RLS`, `@append-only`.

Actual: `@workflow_permission_grants.scope_type` lacks `@tenant`. `@access_permission_grants` has `@tenant`,null but `@enforce_grant_administration` rejects non-`@access.manage_grants`. WP01 `@enforce_onboarding_review` skips `@workflow.approve`,`@tenant`. `@onboarding_reviews`,`@RLS`,`@append-only`,`@kind='submitted'`,`@membership`,no-self only.

**Application-level insufficient:** direct `@bomi_app`,`@onboarding_reviews`,`@tenant`,`@append-only`.

## 2. Smallest compatible additive change

No `@onboarding.*`. No `@access_permission_grants`,`@workflow.approve`. No new table. `@append-only`.

**Objects:** `@workflow_permission_grants`, `@bomi.current_actor_holds_workflow_permission`, `@reject_invalid_workflow_permission`, `@enforce_workflow_write`, `@onboarding_reviews`, `@enforce_onboarding_review`, `@onboarding_reviews`,`@RLS`.

**Design:** allow `@scope_type='tenant'`,`@scope_id=null` only for `@workflow.approve`; require `@workflow.approve`,`@tenant`,`@membership`,`@no-self`. Keep `@workflow_permission_grants`,`@append-only`,`@audit`, exact node.

## 3. Migration + policy implications

Proposed future additive migration; not created. Keep WP01 `0015`+`015`. `@append-only`, no drop. `@RLS`,`@FORCE`, no `@PUBLIC`,`@bomi_app`,`@membership`,`@tenant`,`@workflow.approve`, no `@access.manage_grants`, no `@authority`. `@append-only`,`@audit`.

**Not applied; separate `@migration` owner + independent `@R9`,`@RES`,`@R2`,`@RES2`,`@append-only`,`@RLS`,`@no @PUBLIC`,`@pg_trigger_depth`,`@RES8`,`@Supabase`,`@Supavisor`,`@PgBouncer`.**

## 4. Independent security + verification

Required before any implementation. `@append-only`,`@RLS`,`@no @PUBLIC`,`@bomi_app`,`@no-self`,`@membership`,`@tenant`. Negative direct-`@bomi_app`,`@onboarding_reviews`,`@tenant`,`@append-only`. `@workflow.submit`. Local not hosted. `@R9`,`@RES`,`@R2`,`@RES2`,`@RES8`,`@pg_trigger_depth`.

## 5. Separate owner approval

Approve `REQUIRES ADDITIVE DATABASE CHANGE`. Separate `@migration`. No WP01 rewrite. No ``.

**No A-WP02-01..04 implemented. Stop.**

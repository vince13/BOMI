# BOMI-IMPL-017 WP02 Remediation 001

**Status: IMPLEMENTED — NOT YET OWNER-ACCEPTED.** Not marked accepted. WP01 accepted unchanged. `BOMI-IMPL-017` in progress; no WP03/WP04; no `BOMI-IMPL-018`. No shared/live/hosted migration; disposable local only. `R9 OPEN`,`RES-1-8 OPEN`,`R2`,`RES-2`; `authority_limits.enforcement=not_enforced`. No Git. No ``.

## Additive DB

`0016_onboarding_wp02_enforcement.sql`,`016_onboarding_wp02_enforcement_rls.sql`. After `0015`+`015`. No WP01 rewrite. `@workflow_permission_grants`,`@tenant`,`@workflow.approve`,`@scope_id=null`,`@append-only`, no `@access.manage_grants`, no `@onboarding.*`. `@workflow.submit`,`@append-only`. `@RLS`,`@FORCE`, no `@PUBLIC`,`@bomi_app`. `@onboarding_reviews`,`@append-only`,`@kind='submitted'`,`@append-only`. `@onboarding_submit_revision`,`@append-only`. `@workflow.approve`,`@append-only`.

**Fresh disposable applies 35 files; `@append-only`.**

## Blockers

- A-WP02-01 `@POST :id/revisions`,`@PATCH :id/revisions/:revisionId`,`@kind='draft'`,`.strict`,`@kind='submitted'`,`@append-only`.
- A-WP02-02 `@POST :id/transition`,`@append-only`. no `@activated`, no canonical. `@append-only`.
- A-WP02-03 `@workflow.approve`,`@tenant`,null,`@append-only`.
- A-WP02-04 `@workflow.submit`,`@append-only`.

## Verify

jest 27+2,98+11; typecheck; `eslint`; `prisma`; build; disposable. `@append-only`.

**IMPLEMENTED — NOT YET OWNER-ACCEPTED.**

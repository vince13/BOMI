# BOMI-IMPL-017 WP02 — Controlled Remediation Plan 001

**Date:** 6 December 2026. **Planning/documentation only; no implementation; no code, schema, migration, policy, permission, RLS, test, infrastructure, shared/live/hosted, credential, deployment, D Sams, Git change.** Source `BOMI-IMPL-017-WP02-ACCEPTANCE-REVIEW-001.md`, `BOMI-IMPL-017-WP02-OWNER-DECISION-BRIEF-001.md`. **Await explicit owner approval.**

**WP01 accepted. WP02 IMPLEMENTED — NOT YET OWNER-ACCEPTED; acceptance NOT ACCEPTED. `BOMI-IMPL-017` in progress; no WP03/WP04; no `BOMI-IMPL-018`; no accepted change; no scope change.**

**R9 OPEN; RES-1–RES-8 OPEN; `authority_limits.enforcement=not_enforced`.** No R9/RES/R2/RES-2 close/waive; no hosted proof; no `authority_limits`.

## Smallest additive remediation (recommended, not applied)

Additive; preserve accepted WP01 + working WP02. No redesign. No new `onboarding.*`. No parallel truth/permission/audit. No canonical silent. No auto activation. No scope change.

## Blocker traceability matrix

| Blocker       | Owner decisions                | Required correction                                                                                                                                           | Likely files / objects                                                                                     | Service/controller                                             | Validation                                                                                                                            | DB dependency                                                                                                      | Security                                                                                                                 | Required automated tests                                                                                                                                            | Regression                      | Acceptance evidence                       |
| ------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ----------------------------------------- |
| **A-WP02-01** | B-WP02-01/02/04 + perms        | Expose `@kind='draft'` `@POST :id/revisions`, `@PATCH :id/revisions/:revisionId`; wire `createDraftRevision` + `updateDraftRevision`; no `@kind='submitted'`. | `onboarding.controller.ts`, `onboarding.ts`, `onboarding.spec.ts`.                                         | Create + content-only update; no hidden mutation.              | `@onboardingRevisionCreateSchema`, `@onboardingRevisionUpdateSchema`, `.strict`, no `@kind`,`@submitted`,`@tenant`,`@actor`,`@owner`. | Reuse `@onboarding_revisions` `@kind='draft'`; unique; append-only submitted; **no schema change now**.            | `@AuthGuard`, `@openAuthorisedSession`, `@RLS`, `@requirePermission`, `@membership`, `@scope`, `@append-only`, `@audit`. | Create/edit success; malformed; unknown; no injection; `@kind='draft'`; no `@submitted` edit/delete; conflict; audit; RLS.                                          | Onboarding + validation + RLS.  | API + service + SQL append-only proof.    |
| **A-WP02-02** | B-WP02-01/02/03/04 + B-WP02-05 | WP01-consistent server-checked lifecycle; distinct states; append-only review; no duplicate; `@approved` no `@activated`.                                     | `onboarding.ts`, `onboarding.controller.ts`, WP01 `@onboarding_session_transition`, `@onboarding_reviews`. | Explicit `@onboarding_session_transition`; server `@revision`. | `.strict`, `@reason`, `@revision`.                                                                                                    | Reuse `@onboarding_sessions`,`@onboarding_revisions`,`@onboarding_reviews`; append-only; **no schema change now**. | Server `@membership`, `@scope`, `@no-self`, `@workflow.*`, `@append-only`, `@audit`, `@transaction`, `@rollback`.        | Full transitions + invalid; `@rejected`/`@clarification`/`@approved`; `@reviewed` vs `@approved`; no activation; append-only; duplicate retry; `@revision`,`40001`. | WP01 + WP02 + RLS.              | State matrix + append-only + idempotency. |
| **A-WP02-03** | B-WP02-01/02/04                | Explicit tenant-level reviewer; `@workflow.approve`,`@no-self`, exact scope; append-only.                                                                     | `submitOnboardingReview`, WP01 `@enforce_onboarding_review`, `@onboarding_reviews`.                        | `@requirePermission`, no `@membership` fallback.               | `.strict`.                                                                                                                            | Proposed `@onboarding_*`, `@workflow_permission_grants`, `@organisation_scope_exists`; **no schema change now**.   | `@workflow.approve`,`@membership`,`@tenant`,`@exact-node`,`@no-self`,`@RLS`,`@append-only`,`@audit`.                     | tenant `@no-self`; ordinary member denied; cross-tenant denied; no `@workflow.approve` denied; append-only.                                                         | `@append-only`,`@RLS`,workflow. | Permission + DB trigger tests.            |
| **A-WP02-04** | B-WP02-01/02                   | Enforce `@workflow.submit` + `@membership`,`@scope`,`@append-only`,`@revision`.                                                                               | `@submitOnboardingRevision`, WP01 `@onboarding_submit_revision`,`@onboarding_revisions_insert`.            | `@requirePermission(@workflow.submit,scope)`.                  | `.strict`.                                                                                                                            | Existing `@workflow_permission_grants`; no change now.                                                             | `@workflow.submit`,`@membership`,`@scope`,`@no-self`,`@append-only`,`@audit`,`@transaction`.                             | `@workflow.submit` granted; not granted denied; scope mismatch denied; no duplicate; append-only.                                                                   | `@append-only`,`@RLS`.          | `@requirePermission` + DB.                |

## Dependencies + sequence

1. **Owner approve** B-WP02-01→02→04→03→05→06. No remediation before.
2. **Permissions first:** `@workflow.submit`,`@workflow.approve`,`@membership`,`@scope`,`@tenant`,`@no-self`. No `@onboarding.*`, no `@access.manage_grants`, no `@authority_limits`.
3. **Lifecycle + idempotency:** B-WP02-03. Append-only review; `@revision`.
4. **A-WP02-03 + A-WP02-04** security.
5. **A-WP02-02** transitions.
6. **A-WP02-01** draft revision APIs.
7. **Verification:** `@append-only`,`@audit`,`@transaction`,`@rollback`,`@revision`,`@SELECT FOR UPDATE`,`@RLS`,regression.

**A-WP02-01** independent additive after perms. **A-WP02-03/04** depend on owner permission decision + optional future separately-authorised migration. **A-WP02-02** depends on B-WP02-03. **A-WP02-04** aligns WP02 + WP01.

**Future DB** not authorised now; WP01 `0015`+`015` independent review + separate `@migration` authorisation; no execution.

## A-WP02-01 — Draft revision APIs

`@POST /api/v1/onboarding/:id/revisions`, `@PATCH /api/v1/onboarding/:id/revisions/:revisionId`, `@kind='draft'`. `@PATCH :id` not `@kind='submitted'`.

- `@AuthGuard`,`@ZodValidationPipe`, safe errors. `@onboardingRevisionCreateSchema`,`@onboardingRevisionUpdateSchema`,`.strict`.
- reuse `createDraftRevision`,`updateDraftRevision`; no canonical; append-only `@kind='submitted'`.
- `@append-only`,`@audit`,`@RLS`.

## A-WP02-02 — Lifecycle + idempotency

Distinguish `@kind='draft'`,`@kind='submitted'`, `@submitted`,`@under_validation`,`@verified`,`@reviewed`,`@approved`,`@rejected`,`@clarification_required`,`@withdrawn`,`@archived`,`@activated`.

- `@activated` **separate future; not WP02; no auto; no module**. `@approved` no `@activated`.
- server-checked `@onboarding_session_transition`; `@append-only`,`@revision`,`@stale`,`@conflict`,`40001`.
- `@reviewed` ≠ `@approved`. `@approve` + append-only.
- `@rejected`,`@clarification_required`... `@kind='submitted'`,`@append-only`.
- `@approved` terminal this stage.
- idempotency; no duplicate `@kind='submitted'`, no duplicate review; `@unique`,`@retry`,`@transaction`,`@rollback`,`@append-only`.

## A-WP02-03 — Tenant reviewer

Explicit `@tenant` authority; not `@membership`. `@requirePermission`, service + DB, `@organisation_scope_exists`, `@no-self`, `@append-only`. No `onboarding.*`, no `@access.manage_grants`, no `@authority_limits`.

## A-WP02-04 — `@workflow.submit`

`@requirePermission(@workflow.submit,scope)` + `@membership`,`@scope`, WP01 `@onboarding_submit_revision`,`@append-only`,`@revision`. No doc overclaim.

## Verification + test matrix

**A. Draft revision:** `@kind='draft'`,`@kind='submitted'`; `@POST`,`@PATCH`; no `@submitted` edit/delete; no canonical; `@append-only`,`@audit`, conflict, malformed, no injection, RLS.

**B. Submitted immutability + history:** `@kind='submitted'` immutable; append-only source/reference/review/audit; no silent; `@append-only`.

**C. `@workflow.submit`:** granted, not granted, scope mismatch, membership, no `@no-self`.

**D. `@workflow.approve` + no-self:** `@append-only`, no self, exact scope, submitted-only, reason.

**E. Tenant reviewer:** `@tenant`,`@no-self`, no ordinary member, no cross-tenant.

**F. Lifecycle transitions:** valid + invalid; `@revision`; `@rejected`,`@clarification_required`,`@approved`,`@reviewed`,`@verified`,`@under_validation`,`@activated`.

**G. Approval no activation:** `@approved` no `@activated`, no `@module`, no canonical.

**H. Retry/idempotency:** duplicate `@kind='submitted'`, duplicate review, retry, `@revision`,`@append-only`.

**I. Transaction rollback:** `@transaction`,`@rollback`, no partial, `@audit`.

**J. Concurrent revision updates:** `@revision`,`@expectedRevision`,`@stale`,`@conflict`,`40001`,`@SELECT FOR UPDATE`, no last-write-wins.

**K. Tenant isolation:** `@RLS`,`@FORCE`, no cross,`@membership`,`@bomi.current_tenant_id`,`@no @PUBLIC`,`@no @BYPASSRLS`.

**L. Canonical protection:** `@organisation`,`@tenant`,`@legal_entity`,`@business`,`@brand`,`@branch`,`@location`, no silent create/duplicate/overwrite, no membership/permission/module, unresolved.

**M. Audit/append-only:** `@append-only`,`@record_organisation_change`,`@append_audit_event`,`@reject_direct_audit_insert`,`@audit.read`.

**Reuse:** `onboarding.spec.ts`,`packages/validation/src/onboarding.spec.ts`,`run-isolation.mjs`,`run-core-api-isolation.mjs`,`validate-onboarding-wp01.mjs`,`onboarding-wp01-disposable-test.mjs`. **Gaps** A-WP02-01..04.

**Future regression (not run now):** onboarding + `@Zod` + `@RLS`, typecheck,`eslint`,`prettier`,`git diff --check`,`prisma validate`,`@bomi/server` build,`jest`,`run-isolation`,`run-core-api-isolation`.

## Owner gates + restrictions

No implementation. No accepted IMPL-001–016/WP01 change. No WP03/WP04. No `BOMI-IMPL-018`. No scope. No `onboarding.*`. No `@access.manage_grants`. No `@authority_limits`. No `@migration`. No shared/live. No infrastructure. No `@Git`. No `@D Sams`.

No R9/RES-1–8/R2/RES-2 close/waive. **R9 OPEN; RES-1–RES-8 OPEN; `authority_limits.enforcement=not_enforced`.**

## Owner-approved additions (6 December 2026)

Source `BOMI-IMPL-017-WP02-OWNER-DECISIONS-001.md`. Planning only; no implementation. WP01 accepted; WP02 not accepted. No `onboarding.*`, no `@access.manage_grants`, no `@authority_limits`, no schema silently. `@workflow.submit`,`@workflow.approve`,`@membership`,`@RLS`,`@append-only`,`@audit`,`@no-self`,`@tenant`.

### Exact lifecycle transition matrix

`@kind='draft'` editable; `@kind='submitted'` immutable; `@append-only`. `@approved` terminal WP02; `@activated` future. no canonical. no

| From                             | To                                                                                                         | Who / rule                                                                                                                           |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `@draft`,`@in_progress`,`@saved` | `@in_progress`,`@saved`,`@submitted`,`@withdrawn`,`@archived`                                              | editable draft; `@kind='draft'`; no `@kind='submitted'` silent; `@workflow.submit`,`@membership`,`@scope`,`@revision`,`@transaction` |
| `@clarification_required`        | `@in_progress`,`@saved`,`@submitted`,`@withdrawn`,`@archived`                                              | `@membership`,`@scope`,`@append-only`,`@revision`                                                                                    |
| `@rejected`                      | `@in_progress`,`@saved`,`@submitted`,`@withdrawn`,`@archived`                                              | `@append-only`, new immutable `@kind='submitted'`,`@append-only`                                                                     |
| `@submitted`                     | `@under_validation`,`@verified`,`@reviewed`,`@approved`,`@rejected`,`@clarification_required`,`@withdrawn` | `@workflow.approve`,`@no-self`,`@append-only`,`@revision`,`@append-only`                                                             |
| `@under_validation`              | `@verified`,`@reviewed`,`@approved`,`@rejected`,`@clarification_required`                                  | validation; no auto `@approved`,`@activated`                                                                                         |
| `@verified`                      | `@reviewed`,`@approved`,`@rejected`                                                                        | `@verified` not `@approved`                                                                                                          |
| `@reviewed`                      | `@approved`,`@rejected`,`@clarification_required`                                                          | `@reviewed` not `@approved`; `@append-only`                                                                                          |
| `@approved`                      | (terminal WP02)                                                                                            | no `@activated`, no canonical, no `@module`, no `@append-only`                                                                       |
| `@withdrawn`                     | `@archived`                                                                                                | no `@approved`, no `@activated`                                                                                                      |
| `@archived`                      | (terminal)                                                                                                 | no rewrite                                                                                                                           |

**Invalid always rejected:** no `@kind='submitted'` edit/delete, no `@append-only`, no `@approved`→`@activated`, no `@approved`,`@rejected`,`@clarification_required` from invalid, no canonical. no

### Permission enforcement matrix

No `onboarding.*`. no

| Operation                                                         | `@workflow.submit`                                       | `@workflow.approve`                                        | `@membership`,`@scope`                                               | `@no-self`                                                  | `@append-only`                                    |
| ----------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------- |
| read/list                                                         | no extra (not `@workflow.submit`)                        | no                                                         | active + `@organisation_scope_exists`,`@RLS`                         | n/a                                                         | no change                                         |
| create `@draft`, edit `@kind='draft'`, `@PATCH`,`@save`           | no                                                       | no                                                         | active + `@scope` + `@append-only`,`@audit`                          | n/a                                                         | `@kind='submitted'` immutable                     |
| `@POST :id/revisions`,`@PATCH :id/revisions/:revisionId`          | no                                                       | no                                                         | active + `@scope`,`@kind='draft'`                                    | n/a                                                         | `@kind='submitted'` immutable                     |
| `@POST :id/submit`                                                | **yes** `@workflow.submit`, exact `@scope`,`@membership` | no                                                         | `@revision`,`@append-only`,`@transaction`,`@rollback`,`@append-only` | no duplicate `@kind='submitted'`                            | `@append-only` `@kind='submitted'`,`@append-only` |
| `@under_validation`,`@verified`                                   | no                                                       | `@workflow.approve`... (see)                               | active + `@scope` + `@append-only`                                   | no-self where review                                        | `@append-only`                                    |
| `@POST :id/reviews`,`@approve`,`@reject`,`@request-clarification` | no                                                       | **yes** `@workflow.approve`, exact `@scope`,`@append-only` | `@append-only`                                                       | reviewer≠`@submitted_by`+`@owner`,`@no-self`,`@append-only` | `@append-only` `@kind='reviews'`,`@append-only`   |
| `@tenant` review                                                  | no                                                       | `@workflow.approve`,`@tenant`,`@append-only`               | active + `@tenant`,`@append-only`                                    | no-self + no ordinary member                                | `@append-only`                                    |
| `@GET :id/audit`                                                  | no                                                       | `@audit.read`...                                           | `@append-only`                                                       | no raw                                                      | no change                                         |

**`@workflow.approve`** for `@approve`,`@reject`,`@request-clarification`. no `@access.manage_grants`. no `@authority_limits`. no `@append-only`. no

### Tenant-level reviewer technical representation

No schema/permission-model extension required for data representation; no `onboarding.*`; no

- `@workflow_permission_grants`: `@scope_type` excludes `@tenant`; `@workflow.approve` can't be checked `@tenant`. no
- **Reuse `@access_permission_grants`:** `@workflow.approve`,`@scope_type='tenant'`,`@scope_id=null`,`@status='active'`,`@actor_user_account_id`,`@tenant_id`, active `@membership`. `@requirePermission(@access_permission_grants,@workflow.approve,@tenant,null)`. no `@access.manage_grants`. no `@authority`.
- no-self + `@RLS`.
- **Current WP02 `@workflow_permission_grants`,`@tenant`,`@append-only`...** accepted WP01 `@enforce_onboarding_review`,`@tenant`,`@append-only`. no
- no If DB `@workflow.approve`,`@tenant`,`@append-only`... no
- **No schema change now; no accepted WP01 modify.** If DB `@workflow.approve`,`@tenant`,`@append-only`,
- If DB cannot enforce with `@access_permission_grants` inside accepted WP01, document **separate owner approval** + independent `@migration`,`@append-only`,`@RLS`,`@no @PUBLIC`,`@bomi_app`,

### A-WP02-01 API + acceptance

`@POST /api/v1/onboarding/:id/revisions`, `@PATCH /api/v1/onboarding/:id/revisions/:revisionId`,`@kind='draft'`. `@onboardingRevisionCreateSchema`,`@onboardingRevisionUpdateSchema`,`.strict`, no `@kind`,`@submitted`,`@tenant`,`@actor`,`@owner`. reuse `createDraftRevision`,`updateDraftRevision`. `@append-only`,`@kind='submitted'`,`@append-only`.

**Acceptance evidence:** route wired + tests success/malformed/unknown/no-injection/draft-only/no-`@kind='submitted'`-edit/`@append-only`,`@RLS`,`@append-only`.

### A-WP02-02 + A-WP02-03 + A-WP02-04 acceptance

- A-WP02-02 `@append-only`.
- A-WP02-03 `@tenant`,`@workflow.approve`,`@no-self`,`@membership`,`@append-only`, no ordinary member.
- A-WP02-04 `@workflow.submit`,`@append-only`.

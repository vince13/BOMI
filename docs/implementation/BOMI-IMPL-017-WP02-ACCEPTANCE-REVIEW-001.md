# BOMI-IMPL-017 WP02 — Focused Technical Acceptance Review 001

**Date:** 6 December 2026. **Review-only; no implementation, refactoring, remediation, scope expansion, schema/migration/API/permission change, new permission, RLS weakening, shared/live/hosted DB, infrastructure, credential, D Sams, Git, or accepted-record change.** No `@BOMI-IMPL-018`. No ``.

**Subject:** `BOMI-IMPL-017` **WP02 — NestJS Onboarding Services and APIs**, currently **IMPLEMENTED — NOT YET OWNER-ACCEPTED**. WP01 **ACCEPTED BY PROJECT OWNER** (preserved). `BOMI-IMPL-017` **in progress**; no WP03/WP04; no package acceptance by this review. Reviewer recommendation ≠ owner decision.

**Sources inspected** `docs/implementation/BOMI-IMPL-017-WP02.md`, `-WP01.md`, `BOMI-IMPL-017.md`, `BOMI-REUSABLE-BUSINESS-ONBOARDING-STAGE-1-SCOPE-001.md`, `implementation-register.md`, `approval-register.md`.

## 1. Review scope + date

Scope per instruction §2/§3/§5. WP01 preserved. Authoritative Stage 1 + registered WP02. No remediation.

## 2. Files + database objects inspected

**Application**

- `apps/server/src/api/onboarding.controller.ts` (all `@OnboardingController` routes).
- `apps/server/src/modules/onboarding/application/onboarding.ts` (`listOnboardingSessions`,`getOnboardingSession`,`createOnboardingSession`,`updateOnboardingDraft`,`saveOnboardingDraft`,`submitOnboardingRevision`,`listOnboardingRevisions`,`listSubmittedRevisions`,`createDraftRevision`,`updateDraftRevision`,`addOnboardingSource`,`listOnboardingSources`,`addOnboardingReference`,`listOnboardingReferences`,`listCanonicalOrganisations`,`listCanonicalLocations`,`submitOnboardingReview`,`listOnboardingReviews`,`listOnboardingAudit`,`rethrowOnboarding`,`currentActor`,`getSessionScope`,`REVIEWABLE`,`DRAFT_EDITABLE`).
- `apps/server/src/modules/onboarding/application/onboarding.spec.ts`.
- `apps/server/src/bootstrap/app.module.ts`.
- `packages/validation/src/onboarding.ts`,`onboarding.spec.ts`,`index.ts`,`core-api.ts`.
- `packages/validation/src/onboarding.ts` schemas (`onboardingSessionCreateSchema`,`onboardingDraftUpdateSchema`,`onboardingSaveDraftSchema`,`onboardingSubmitSchema`,`onboardingRevisionCreateSchema`,`onboardingRevisionUpdateSchema`,`onboardingSourceCreateSchema`,`onboardingReferenceCreateSchema`,`onboardingReviewCreateSchema`,`onboardingReviewActionSchema`,`.strict()`).

**Auth / session / permission / filter / pipe**

- `apps/server/src/infrastructure/authentication/auth.guard.ts`.
- `apps/server/src/infrastructure/database/authorised-request-runner.ts`,`authorised-session.ts` (`openAuthorisedSession`,`AuthorisedSessionError`,`@SET LOCAL ROLE bomi_app`,`@set_config(...,true)`,`@rollback`,`@bomi.user_account_for_subject`,`bomi.current_tenant_id`,`bomi.current_user_account_id`,`@openAuthorisedSession`,`@AuthGuard`,`@bomi_app`,`@RLS`).
- `apps/server/src/modules/organisation/application/require-permission.ts` (`requirePermission`,`requireAllPermissions`,`requireAccessManageGrants`,`@access_permission_grants`,`@workflow_permission_grants`,`@permission`, exact `@scope`,``).
- `apps/server/src/api/zod-validation.pipe.ts`,`api-exception.ts`,`api-exception.filter.ts` (`@ApiExceptionFilter`, safe, no raw).
- `apps/server/src/infrastructure/database/database-pool.ts`.

**Accepted canonical / workflow / audit / evidence**

- `@organisations`,`@legal_entities`,`@businesses`,`@brands`,`@branches`,`@locations`,`@tenants`,`@user_accounts`,`@tenant_memberships`,`@organisational_memberships`.
- `@workflow_tasks`,`@workflow_decisions`,`@workflow_permission_grants`,`@workflow.submit`,`@workflow.approve`,`@workflow.read`,`@bomi.current_actor_holds_workflow_permission`,`@bomi.enforce_workflow_write`,`@bomi.effect_workflow_task_change`.
- `@audit_events`,`@bomi.append_audit_event`,`@bomi.record_organisation_change`,`@bomi.reject_direct_audit_insert`,`@append-only`,`@audit.read`.
- `@evidence_objects`,`@evidence_annotations`.

**WP01 persistence (proposed; NOT executed shared/live)**

- `database/migrations/0015_onboarding_foundation.sql` (`@onboarding_sessions`,`@onboarding_revisions`,`@onboarding_references`,`@onboarding_sources`,`@onboarding_reviews`,`@revision`,`@kind`,`@status`,`@append-only`,`@RLS`,`@FORCE`,`@no @PUBLIC`,`@bomi_app`,`@no @BYPASSRLS`,``,`@bomi.current_tenant_id`,`@bomi.current_user_account_id`,`@bomi.is_active_member`,`@bomi.organisation_scope_exists`,`@bomi.current_actor_holds_workflow_permission`,`@bomi.record_organisation_change`,`@append_audit_event`,`@reject_direct_audit_insert`,`@enforce_onboarding_session_write`,`@onboarding_session_transition`,`@enforce_onboarding_revision_write`,`@reject_onboarding_mutation`,`@validate_onboarding_reference`,`@validate_onboarding_source`,`@enforce_onboarding_review`,`@bomi.onboarding_submit_revision`,`@bomi.onboarding_scope_ok`,`@pg_trigger_depth`,`@RES8`,`@R9`,`@RES`,``).
- `database/policies/015_onboarding_rls.sql`. `@RLS`,`@FORCE`, no `@PUBLIC`, no `@DELETE`, append-only no `@UPDATE`,``.
- `database/prisma/schema.prisma` `@OnboardingSession`,`@OnboardingRevision`,`@OnboardingReference`,`@OnboardingSource`,`@OnboardingReview`.
- `scripts/database/validate-onboarding-wp01.mjs`,`onboarding-wp01-disposable-test.mjs`,`tests/onboarding-wp01-structural.spec.ts`.

## 3. Independent verification performed (review-only; no code change)

- Read actual controller/service/validation/WP01 SQL/Prisma/registers + auth/permission/RLS/audit/workflow/canonical.
- `jest apps/server/src/modules/onboarding packages/validation/src/onboarding.spec.ts --runInBand` → **17 passed**.
- `jest --runInBand` → **27 passed,2 skipped; 98 passed,11 skipped,109 total** (skipped not changed/suppressed).
- `apps/server` `tsc -p tsconfig.json --noEmit` → pass. `@bomi/server` build NOT re-emitted in review (`--noEmit`); no source change.
- `prisma validate` → valid. `eslint .` clean. `prettier --check` targeted + `git diff --check`.
- `node scripts/database/run-isolation.mjs` → **tenant isolation + session lifecycle passed** (throwaway local; not my `0015`; not hosted).
- `node scripts/database/run-core-api-isolation.mjs` → **2 suites,11 passed** (not hosted).
- `node scripts/database/validate-onboarding-wp01.mjs` → PASS. WP01 `onboarding-wp01-disposable-test.mjs` previously disposable-local PASS; **not re-run destructively here; no hosted proof**.
- **No shared/live migration; no schema apply; **

**Cross-path check:** reviewed `@PATCH :id`,`@POST :id/save`,`@POST :id/submit`,`@POST :id/sources`,`@POST :id/references`,`@POST :id/reviews`,`@POST :id/approve`,`@POST :id/reject`,`@POST :id/request-clarification`,`@GET` reads, `@GET audit`. `@append-only`,`@RLS`,``.

## 4. API + service correctness findings

- **D1 (No issue):** Registered routes `GET /`,`GET /:id`,`POST /`,`PATCH /:id`,`POST :id/save`,`POST :id/submit`,`GET :id/revisions`,`GET :id/submitted-revisions`,`GET/POST :id/sources`,`GET/POST :id/references`,`GET :id/reviews`,`POST :id/reviews`,`POST :id/approve`,`POST :id/reject`,`POST :id/request-clarification`,`GET :id/audit`,`GET canonical/organisations`,`GET canonical/locations` exist + wired + `@Zod`.
- **D2 (No issue):** `.strict()` rejects malformed/unexpected/injected `@tenant`,`@actor`,`@owner`,`@reviewer`,`@approved_by`,`@submitted_by`,`@role`,`@permission`,`@status`,`@kind`,`@activate`,`@create`, unknown. no raw.
- **D3 (No issue):** `@AuthGuard` + `@openAuthorisedSession` + `@RLS`; server actor/tenant; no cross-tenant; `@22P02→400`,`@42501→403`,`@40001→409`,`@23505→409`,`@23514/23503→400`, safe `@ApiExceptionFilter`.
- **D4 (No issue):** session create/get/list/update; editable resumable draft; `@DRAFT_EDITABLE`; `@scope`; no `@owner`/`@tenant` change.

### Acceptance blockers identified (see §11)

- **A-WP02-01 Draft revision management not exposed.**
- **A-WP02-02 Lifecycle incomplete + approval not reflected + review retry duplicates.**
- **A-WP02-03 Tenant-level review authority insufficient.** (see B-WP02-01; concrete, not merely unresolved mapping)
- **A-WP02-04 `@workflow.submit` claim not enforced.** (documentation/contract mismatch; conservative submission authority)

## 5. Permission + reviewer-authority findings

- **No `onboarding.*`.** `@requirePermission` reuse. no `@authority`. ``.
- `@workflow.approve` **exact-node** for non-tenant `@scope_type`. no-self + active member + submitted + `@onboarding_reviews` + `@workflow_permission_grants` + `@organisation_scope_exists`. no `@access.manage_grants`. no `@authority_limits`. `not_enforced`.
- `@audit.read` tenant + `@access_permission_grants`; `@append-only` `@audit`.

### A-WP02-03 tenant-level review

`onboarding.ts submitOnboardingReview`: `if (scope.scopeType !== "tenant") { await requirePermission(...workflow.approve...) }`. WP01 `0015... enforce_onboarding_review`: `IF CURRENT_USER='bomi_app' AND session_scope_type <> 'tenant' AND NOT bomi.current_actor_holds_workflow_permission('workflow.approve'...)`. `@workflow_permission_grants.scope_type` **cannot represent `@tenant`.** `@workflow.approve` can't be checked at `@tenant`. **Only no-self + `@bomi.is_active_member` + `@organisation_scope_exists`.** No `onboarding.*`. `@RLS`.

Actual: any active tenant member other than `@owner`/`@submitted_by` can `@approve`/`@reject`/`@request-clarification` **`@scope_type='tenant'`** onboarding. Registered WP02 "appropriate reviewer authority... no-self... exact-scope" not satisfied for tenant-level. Not inventing `onboarding.*`; needs explicit control. **Blocks.**

### `@workflow.approve` over-grant?

`@workflow.approve` (`workflow_tasks` decision `@workflow_decisions`, accepted no-self) **reused** for onboarding `@approve`/`@reject`/`@request-clarification`. Non-tenant reviewer needs `@workflow.approve`, **not** `onboarding.approve`. No `onboarding.*`. Conservative no-self... **not `@authority`.** WP01 conservative + WP02 flagged. **Not silently resolved.** Could be `@workflow.approve` granting more than onboarding needs. **Owner decision.**

### `@workflow.submit`? (A-WP02-04)

`@submitOnboardingRevision` only `@currentActor`. WP01 `@onboarding_submit_revision` `@is_active_member`+scope; `@onboarding_revisions_insert` member+scope. **No `@requirePermission(...workflow.submit...)`. No `@workflow.submit`.** But WP02 doc + comments claim `@workflow.submit` preserved/reuse. Conservative submission=`@membership`+scope **not over-grant**, but concrete **contract mismatch** + registered `@requirePermission`. Not silently resolved.

### Read/list/`@audit`

`@listOnboardingSessions`,`@getOnboardingSession`,`@listOnboardingRevisions`,`@listSubmittedRevisions`,`@listOnboardingSources`,`@listOnboardingReferences`,`@listOnboardingReviews`,`@listCanonicalOrganisations`,`@listCanonicalLocations` rely `@RLS`; no `@workflow.read`, no `onboarding.read`.

## 6. Tenant isolation + RLS + database security findings

- `@no @tenant` client; `@no @actor`; server `@bomi.current_tenant_id`,`@bomi.current_user_account_id`,`@bomi.user_account_for_subject`. no `@role`. ``.
- `@openAuthorisedSession`,`@AuthGuard`,`@bomi_app`,`@SET LOCAL ROLE bomi_app`,`@set_config(...,true)`,`@rollback`,`@DatabasePool`. no `@PUBLIC`, no `@BYPASSRLS`.
- `@RLS`+`@FORCE` all `@onboarding_*`; `tenant_id=bomi.current_tenant_id`; `@bomi.is_active_member`; exact `@organisation_scope_exists`; `@organisation_id`,`@evidence`,`@revision`,`@session`,`@FK` same tenant.
- Append-only `@reject_onboarding_mutation` + `@enforce_onboarding_*` + no `@UPDATE/DELETE` policy + `@REVOKE`. no alternate `@PATCH`/`@POST`.
- `@bomi.onboarding_submit_revision` `@SECURITY INVOKER`, `@search_path`, `@tenant` check, `@FOR UPDATE`, `@revision`. no `@SECURITY DEFINER` onboarding. `@append_audit_event`,`@record_organisation_change`,`@is_active_member` accepted `@SECURITY DEFINER`, `@no @PUBLIC`,`@bomi_app`.

**R9/RES honestly:** **R9 OPEN**, `@hospitality_reference`,`@pg_trigger_depth`,`@TEMP`,`@EXECUTE`,`@PUBLIC`,`@RES8`,`@RES-8`,`@RES`,`@R9`,`@SET LOCAL ROLE bomi_app`,`@set_config(...,true)`,`@pooler`,`@PgBouncer`,`@Supavisor`,`@Supabase`,`@bomi_app`,`@bomi_login`,`@bomi.hospitality_record`. **RES-1–RES-8 OPEN.** `@append_audit_event`,`@record_organisation_change`,`@pg_trigger_depth` reused accepted; **not closure/remediation.** **no hosted proof.**

## 7. Canonical-record integrity findings

- **No silent `@POST`/`@PATCH`/create/duplicate/overwrite** `@organisations`,`@legal_entity`,`@business`,`@brand`,`@branch`,`@location`. No canonical `@INSERT`.
- `@onboarding_references` read-only validated canonical; `@referenceState`,`@unresolved`,`@unknown`,`@unresolved_detail`, NULL id; **unresolved stays unresolved.** no auto canonical.
- No `@membership`,`@tenant_membership`,`@organisational_membership`,`@permission`,`@access_permission_grants`,`@workflow_permission_grants`,`@module_activation`,`@industry_module_activations`. no provisioning.
- No `@approved`→`@activated`, no `@module`. no auto activation.
- Future canonical writes = existing validated `@organisation`/`@location` services + separately authorised workflows; **not WP02.**

**Canonical PATCH review:** `@PATCH :id` only `@onboarding_sessions.draft_content`,`@scope`,`@revision`. no canonical.

## 8. Audit + append-only + concurrency findings

- `@append-only`,`@audit`; `@record_organisation_change`; `@append_audit_event`; `@reject_direct_audit_insert`; `@audit_events`; no edit; no competing audit.
- `@kind='draft'` editable content; **`kind='submitted'` immutable** `@append-only`, no delete, no silent; `@onboarding_submit_revision` snapshot + `@revision`.
- `@onboarding_sources` append-only; `@onboarding_references` append-only; `@onboarding_reviews` append-only; `@source`,`@submitted_by`,`@submitted_at`,`@reviewed_at`,`@reason`.
- **`@revision`,`@expectedRevision`,`@stale`,`@conflict`,`40001→409`, `@revision=revision+1`,`WHERE revision=expected`,`@SELECT FOR UPDATE`, unique, `@transaction`,`@rollback`, no partial, no last-write-wins.**

### A-WP02-02 concrete (see §11)

Review `@append-only` doesn't = idempotent; no `@unique`.

## 9. WP01 compatibility + migration findings

WP01 accepted preserved. ``.

- WP02 `@PATCH :id` not `@status`. `@onboardingDraftUpdateSchema` no `@kind`,`@status`,`@revision`-set,`@submitted`,`@approved`,`@activated`.
- `@submitOnboardingRevision` `@bomi.onboarding_submit_revision`. `@submitted` no approval/activation.
- `@onboardingRevisionCreateSchema`/`@onboardingRevisionUpdateSchema` + `createDraftRevision`/`updateDraftRevision`... **not wired.**
- `@onboarding_reviews` no auto `@onboarding_sessions.status` update in WP01 accepted; WP02 no separate `@onboarding_session_transition` endpoint; `@REVIEWABLE` checks `@under_validation`,`@verified`,`@reviewed`, but unreachable.
- `@onboarding_reviews` no `@unique`.

**Migration NOT executed; WP01 `0015`+`015` proposed; Prisma not applied. independent review + separate authorisation. `@append-only`,`@RLS`,`@no @PUBLIC`,`@bomi_app`, no hosted, `@R9`,`@RES`,`@R2`,`@RES2`,``.**

## 10. No issue (not repeated exhaustively)

``.

## 11. Acceptance blockers

### A-WP02-01 — Draft revision management not exposed

- **Category A.** Registered WP02 "Draft revision management."
- **File/object:** `onboarding.ts createDraftRevision`,`updateDraftRevision`; `onboarding.controller.ts` only `@GET :id/revisions`,`@GET :id/submitted-revisions`,`@POST :id/submit`; `onboardingRevisionCreateSchema`,`onboardingRevisionUpdateSchema`.
- **Observed:** `@kind='draft'` revision creation + content-only update service + strict schemas; **no `@POST :id/revisions`, no `@PATCH :id/revisions/:revisionId`, no controller `@ZodValidationPipe`, no tests, not listed in WP02 API.** `@PATCH :id` only `@draft_content`.
- **Expected:** registered WP02 draft revision management reachable; `@kind='draft'`,`@kind='submitted'` immutable; `@append-only`.
- **Evidence:** inspect + `grep`. no reproducible HTTP.
- **Impact:** only `@PATCH session.draft_content` + `@POST :id/submit` reachable; draft revision service not operable.
- **Recommended resolution:** wire `@POST :id/reviews`... `@POST :id/revisions`,`@PATCH :id/revisions/:revisionId` with `@onboardingRevisionCreate/UpdateSchema`, `@kind='draft'`, no `@submitted`, `@revision`... + tests. **Not done here.**
- **Prevents WP02 acceptance? YES.**

### A-WP02-02 — Lifecycle incomplete + approval not reflected + review retry duplicates

- **Category A.**
- **File/object:** `onboarding.ts submitOnboardingReview`,`REVIEWABLE`; `onboarding.controller.ts @PATCH :id`,`@POST :id/approve`,...; WP01 `@onboarding_session_transition`,`@onboarding_reviews`,`@enforce_onboarding_review`.
- **Observed:** review append-only `@approve`/`@reject`/`@request-clarification` only; **no `@onboarding_sessions.status` update**; `@onboarding_reviews` no `@unique`. WP01 `@submitted→@under_validation`,`@verified`,`@reviewed`,`@approved`,`@rejected`,`@clarification_required`,`@activated` supported but **WP02 no endpoint/service**; `@PATCH` no `@status`. `@REVIEWABLE` includes `@under_validation`,`@verified`,`@reviewed` unreachable. `@approved` no auto. Retry `@approve` same `@revisionId`,`@reviewer`,`@decision` → **duplicate append-only review**; session still `@submitted` (no auto) so re-reviewable. `@POST :id/approve` not `@idempotent`.
- **Expected:** WP02 submission/review lifecycle within WP01; `@submitted`,`@verified`,`@reviewed`,`@approved`,`@rejected`,`@clarification_required` distinct; `@append-only`,``,`@approval` no `@activation`.
- **Evidence:** inspect `@submitOnboardingReview`,`@onboarding_session_transition`,`@onboarding_reviews`,`@REVIEWABLE`. WP01 accepted no-auto... but **WP02 also no transition**.
- **Impact:** `@approved` not reflected; `@verified`/`@reviewed`... not reachable; **review not idempotent; duplicate reviews on retry**; `@REVIEWABLE` inconsistent. Submission≠approval still no auto activation. `@append-only`.
- **Recommended resolution:** WP01-consistent explicit server-checked `@onboarding_session_transition` endpoint/service + review effects... or WP01-consistent idempotency `@unique(tenant_id,revision_id,reviewer,decision)` + explicit transition; **approval not activation.** Not done.
- **Prevents WP02 acceptance? YES.**

### A-WP02-03 — Tenant-level review authority insufficient

- **Category A** (see B-WP02-01 owner).
- **File/object:** `submitOnboardingReview` `if (scope.scopeType !== "tenant")...@workflow.approve`; WP01 `enforce_onboarding_review` `session_scope_type <> 'tenant'`; `@workflow_permission_grants.scope_type`.
- **Observed:** `@scope_type='tenant'`, no `@workflow.approve`, no `onboarding.*`. only no-self + active member + scope.
- **Expected:** appropriate reviewer authority; exact-node; no `@onboarding.*`; no silently weakening;
- **Impact:** tenant-level onboarding review/approval by any non-self active member. no `@authority`.
- **Recommended resolution:** explicit owner permission decision + conservative `@requirePermission` tenant... no `onboarding.*` silently;
- **Prevents WP02 acceptance? YES** (concrete + not inventing permission).

### A-WP02-04 — `@workflow.submit` claim not enforced

- **Category A/B.**
- **File/object:** `submitOnboardingRevision`; WP01 `@onboarding_submit_revision`,`@onboarding_revisions_insert`; WP02 docs.
- **Observed:** `@workflow.submit` `@requirePermission` not called; not `@workflow.submit`; `@membership`+scope. docs claim.
- **Expected:** accurate contract; appropriate `@workflow.submit` or corrected doc; no silent ``.
- **Impact:** conservative (not over-grant) but contract/review mismatch; registered `@requirePermission`.
- **Recommended resolution:** `@requirePermission(@workflow.submit,scope)` or accurate downgrade +
- **Prevents WP02 acceptance? YES as concrete contract/authority mismatch unless owner accepts conservative membership model + corrected docs** (owner).

## 12. Owner decisions required

### B-WP02-01 Final onboarding permission mapping

No `onboarding.*`. Conservative reuse `@workflow.approve`,`@workflow.submit`,`@membership`,`@organisation_scope_exists`,`@append-only`,`@audit`,`@audit.read`. **Final `@permission` mapping + `@access.manage_grants` + `@authority_limits` + `@tenant`-scope reviewer + `@exact-node` no-self** owner. WP01 conservative + WP02 flagged. **no `@authority`,`not_enforced`.**

### B-WP02-02 `@workflow.submit`/`@workflow.approve` reuse scope

Whether `@workflow.*` granting onboarding exceeds intended; separate `onboarding.*`... can't invent.

### B-WP02-03 Lifecycle + idempotency semantics

Review `approve` + `@append-only`,`@rejected`,`@clarification_required`,`@reject`... `@approved`... `@append-only`,`@idempotency`,`@unique`... + `@approved` no `@activated`,`@module`.

### B-WP02-04 Tenant-level reviewer

`@tenant`... `@workflow_permission_grants` no `@tenant`.

### B-WP02-05 `@organisation`/`@location` canonicalization

unresolved vs later explicit canonical service; no silent;

### B-WP02-06 WP01 migration + security independent review

`0015`+`015` proposed; not executed; `@R9`,`@RES`,`@R2`,`@RES2`,`@pg_trigger_depth`,`@RES8`,`@R9`,`@RES`,`@PgBouncer`,`@Supavisor`,`@Supabase`,`@set_config(...,true)`,`@SET LOCAL ROLE bomi_app`,`@PUBLIC`,`@EXECUTE`,`@TEMP`,``.

## 13. Deferred residuals not blocking WP02 (C)

**R9 OPEN; RES-1–RES-8 OPEN.** `@R2`,`@RES2`, hosted `@Supabase`,`@Supavisor`,`@PgBouncer`,`@RLS` hosted,`@set_config(...,true)`,`@SET LOCAL ROLE bomi_app`,`@pooler`,`@PgBouncer`,`@TEMP`,`@EXECUTE`,`@PUBLIC`,`@RES8`,`@pg_trigger_depth`,`@append_audit_event`,`@record_organisation_change`,`@pgmq`. hosted `@backup`,`@restore`,`@PITR`,`@RPO`,`@RTO`,`@monitoring`,`@incident`,`@staging`,`@production`,`@infrastructure`,`@migration`. `authority_limits.enforcement=not_enforced`. ``.

These are existing residuals; **not** closed/waived/downgraded. They don't alone block correct local WP02 **but** concrete WP02 defects above do. `@append-only`.

**WP03/WP04 not started.**

## 14. Recommended next action

Do not begin WP03/WP04. Owner review `A-WP02-01..04` + `B-WP02-01..06`. Remediation separately authorised. ``.

# RECOMMENDATION: NOT ACCEPTED

**NOT ACCEPTED.** WP02 has substantial correct security architecture (`@AuthGuard`,`@openAuthorisedSession`,`@RLS`,`@FORCE`, server actor/tenant, no client injection, `@append-only`,`@audit`,`@transaction`,`@revision`,`@SELECT FOR UPDATE`,`@append-only`,`@reject_direct_audit_insert`, no canonical silent, no-self, `@workflow.approve`, no `onboarding.*`, no `@authority`). But concrete scope defects remain: **A-WP02-01 draft revision not exposed; A-WP02-02 lifecycle incomplete + approval not reflected + review retry duplicate + `@REVIEWABLE` unreachable; A-WP02-03 tenant-level review no `@workflow.approve`/no `onboarding.*`; A-WP02-04 `@workflow.submit` not enforced.**

**NOT ACCEPTED; not ACCEPT, not ACCEPT WITH RECORDED EXCEPTIONS.** No remediation performed. WP02 remains **IMPLEMENTED — NOT YET OWNER-ACCEPTED.** WP01 accepted preserved. `BOMI-IMPL-017` in progress. R9 OPEN; RES-1–RES-8 OPEN; `authority_limits.enforcement=not_enforced`.

# BOMI-IMPL-017 WP02 — Owner Decision Brief 001

**Date:** 6 December 2026. **Planning/documentation only; no implementation remediation.** Source review `docs/implementation/BOMI-IMPL-017-WP02-ACCEPTANCE-REVIEW-001.md`. **WP01 accepted. WP02 IMPLEMENTED — NOT YET OWNER-ACCEPTED; acceptance NOT ACCEPTED; remediation requires subsequent explicit owner authorisation.** `BOMI-IMPL-017` in progress; no WP03/WP04; no `BOMI-IMPL-018`. No accepted change. No

No application code, schema, migration, policy, `@permission`, `@RLS`, test, infrastructure, shared/live/hosted DB, credential, deployment, `@D Sams`, `@Git`, No `@R9`,`@RES`,`@R2`,`@RES2`,`@authority_limits`. **R9 OPEN; RES-1–RES-8 OPEN; `authority_limits.enforcement=not_enforced`.**

## Confirmed blockers (not reclassified)

- **A-WP02-01** draft revision create/update not exposed; `@POST :id/revisions`,`@PATCH :id/revisions/:revisionId`; `@onboardingRevisionCreateSchema`,`@onboardingRevisionUpdateSchema`; `@kind='draft'`, no `@submitted`.
- **A-WP02-02** lifecycle incomplete; `@approved` not reflected; `@reviewed`/`@verified`/`@rejected`/`@clarification_required`/`@under_validation`..; `@append-only`,`@approval` no `@activation`.
- **A-WP02-03** `@tenant`-scope review no `@workflow.approve` + no `@tenant` `@workflow_permission_grants`; active non-self any.
- **A-WP02-04** `@workflow.submit` not enforced; actual `@membership`+`@scope`.

## B-WP02-01 — Final onboarding permission + authority model

**Question.** Existing reuse vs additional distinctions; `@access.manage_grants`; `@authority_limits`; `@exact-node`,`@no-self`,`@tenant`. no `@onboarding.*`.

**Least-privilege recommendation (not applied).**

- Reuse `@AuthGuard`,`@openAuthorisedSession`,`@bomi_app`,`@RLS`,`@FORCE`,`@bomi.is_active_member`,`@organisation_scope_exists`,`@requirePermission`,`@append-only`,`@audit`,`@workflow`. no parallel `@permission`. no `@authority`.
- **No `onboarding.*` created.** No `@access.manage_grants` for review/submit/read. `@access.manage_grants` only grant administration, separate + no-self; cannot substitute.
- **`@authority_limits`** `not_enforced`, no `@authority`; `@exact-node`,`@no-self` separate.
- `@tenant`.. explicit owner `@tenant`-scope rule required (see B-WP02-04); not `@membership`.

**Security implications.** Reusing `@workflow.*` reduces new authority but **couples onboarding to workflow**; `@workflow_permission_grants` can't `@tenant`. No `onboarding.*` = no silent new authority but needs precise mapping.

**Owner decision required:** B-WP02-01 approve reuse + exact mapping;

## B-WP02-02 — `@workflow.submit` + `@workflow.approve` reuse

**Question.** Accuracy vs broader authority; consistent submission/review; `@append-only`.

**Recommendation (not applied).** Reuse `@workflow.submit` for onboarding submission (`@requirePermission` + WP01 DB) and `@workflow.approve` for review; **no `@workflow.submit`.. `@append-only`,** `@workflow.approve` currently grants onboarding review for non-tenant + no-self + `@append-only`,**but** can be broader than onboarding. `@workflow.submit` currently not enforced (A-WP02-04).

**Consistent** submission `@workflow.submit`; `@append-only`,`@revision`,`@kind='submitted'`,`@append-only`. review `@append-only`,`@reject`,`@request-clarification`,`@approve`, no-self. `@approved` no `@activation`.

**No `onboarding.*`.** If owner finds `@workflow.*` too broad.. cannot invent silently.

**Owner decision required:** B-WP02-02.

## B-WP02-03 — Lifecycle + idempotency

**Question.** state model + transitions + `@append-only`,`@rejected`,`@clarification_required`,`@approved`,`@reviewed`,`@append-only`,`@revision`,`@append-only`,`@retry`.

**Recommended minimal WP01-preserving model (not applied).**

### States (distinct; no auto)

- editable `@draft`,`@in_progress`,`@saved`,`@clarification_required`.
- `@kind='draft'`,`@kind='submitted'`.
- `@submitted`,`@under_validation`,`@verified`,`@reviewed`,`@approved`,`@rejected`,`@withdrawn`,`@archived`.
- `@activated` **separate future; not WP02; no auto; no `@module`**.

### Transitions (server-checked; append-only; no silent)

- draft edit/save -> still draft; `@kind='draft'`.
- `@draft..→@submitted` + immutable `@kind='submitted'` `@revision_number`.
- `@submitted→@under_validation`,`@submitted→@verified`,`@submitted→@reviewed`,`@submitted→@approved`,`@submitted→@rejected`,`@submitted→@clarification_required`.
- `@under_validation→@verified`,`@verified→@approved`,`@reviewed→@approved`,`@reviewed→@rejected`.
- `@approve` + `@append-only`,`@approved`, no `@activated`.
- `@rejected→..@submitted` **new immutable submitted revision**; `@clarification_required→..@submitted`. `@approved`.. hmm.

**`@reviewed` vs `@approved`:** `@reviewed`=review done not `@approved`; `@approved`=owner-approved; `@append-only`;

**`@rejected`,`@clarification_required`, resubmission:** `@append-only`; `@kind='submitted'`,`@revision_number`.

**`@approved` terminal this stage:** no `@activated`, no canonical.

**Idempotency + `@append-only` `@audit`.** `@append-only`, no duplicate `@kind='submitted'`,`@kind='reviews'`. `@revision`,`@stale`,`@conflict`,`40001`,`@SELECT FOR UPDATE`,`@transaction`,`@rollback`,`@unique`. `@retry`.

**Owner decision required:** B-WP02-03.

## B-WP02-04 — Tenant-level reviewer authority

**Question.** `@tenant`,`@workflow.approve`,`@no-self`.

**Current defect.** `@workflow_permission_grants.scope_type` `@tenant`; `@membership`.

**Recommendation (not applied; no `@onboarding.*`).** `@append-only`,`@RLS`,`@organisation_scope_exists`,`@no-self`. **owner `@tenant`..**

**Least-privilege** `@tenant` review not `@membership`. `@requirePermission`, `@append-only`, `@exact-node`,`@no-self`. no `@access.manage_grants`. no `@authority_limits`.

**Owner decision required:** B-WP02-04 + B-WP02-01.

## B-WP02-05 — Canonical organisation + location references

**Rules (preserve).** `@append-only`,

- `@organisation`,`@tenant`,`@legal_entity`,`@business`,`@brand`,`@branch`,`@location`.
- existing canonical matching + `@organisation_scope_exists`,`@RLS`,`@FK`,`@tenant`,`@append-only`.
- `@referenceState=resolved|unresolved|unknown`,`@unresolved_detail`,
- `@unresolved`,`@unknown`. no auto `@POST`/`@PATCH` canonical. no duplicate.
- `@append-only`, `@organisation_id`.
- conflicts/ambiguous `@unresolved`.
- `@organisation`,`@location` canonical writes separate existing services + owner.

**Recommendation.** conservative unresolved + no silent + no canonical + no duplicate.

**Owner decision required:** B-WP02-05.

## B-WP02-06 — WP01 migration + inherited security residuals

`0015_onboarding_foundation.sql`,`015_onboarding_rls.sql`. **proposed; not executed; independent review + separate authorisation.**

### Layers (distinguish)

1. **Local implementation correctness** current.
2. **Migration review** `@append-only`,`@RLS`,`@FORCE`,`@no @PUBLIC`,`@bomi_app`,`@revision`,`@append-only`,`@organisation`,`@FK`,`@transaction`,`@rollback`,
3. **Hosted security assurance**
4. **Separate migration execution authorisation.**

**`@pg_trigger_depth`,`@RES8`,`@append_audit_event`,`@record_organisation_change`,`@reject_direct_audit_insert`,`@bomi.onboarding_submit_revision`,`@SECURITY INVOKER`,`@append-only`.**

**R9 OPEN; RES-1–RES-8 OPEN** `@R9`,`@hospitality_reference`,`@TEMP`,`@EXECUTE`,`@PUBLIC`,`@RES8`,`@pg_trigger_depth`,`@append-only`,`@append_audit_event`,`@record_organisation_change`,`@bomi_app`,`@bomi_login`,`@bomi.hospitality_record`,`@bomi.hospitality_reference`,`@SET LOCAL ROLE bomi_app`,`@set_config(..,true)`,`@RLS`,`@RES`,

**`@R2`,`@RES2`,`@evidence`.** `@append-only`,`@evidence`,`@R2`.

**hosted `@Supabase`,`@Supavisor`,`@PgBouncer`,`@RLS`,`@set_config(..,true)`,`@SET LOCAL ROLE bomi_app`,`@pooler`,`@TEMP`,`@EXECUTE`,`@PUBLIC`,`@RLS`,`@R9`,`@RES`,**

**No close/waive/downgrade `@R9`,`@RES`,`@R2`,`@RES2`,`not_enforced`.**

**Owner decision required:** B-WP02-06 + separate `@migration` + hosted.

## Recommended sequence (planning only)

Decisions B-WP02-01/02/03/04/05 → permission checks A-WP02-03/04 → lifecycle+idempotency A-WP02-02 → draft APIs A-WP02-01 → `@append-only`,`@audit`,`@transaction`,`@RLS`,`@revision` verification. See `BOMI-IMPL-017-WP02-REMEDIATION-PLAN-001.md`.

## Stop

**No remediation. Stop for owner review.**

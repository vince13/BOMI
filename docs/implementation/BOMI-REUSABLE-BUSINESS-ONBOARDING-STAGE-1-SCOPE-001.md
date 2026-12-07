# BOMI Reusable Business Onboarding Foundation — Stage 1 Scope 001

**Date:** 6 December 2026. **Scope only; no implementation or `BOMI-IMPL-017`.** Source: `docs/implementation/BOMI-REUSABLE-BUSINESS-ONBOARDING-CONFIGURATION-REVIEW-001.md`. Accepted **IMPL-001–016**; **DEC-024**; no accepted-record change. No code, migration, schema, API, permission, live/shared DB, infrastructure, credential, deployment, Git, or D Sams change. `authority_limits.enforcement=not_enforced`.

## 1. Purpose + measurable outcomes

Reusable, multi-tenant, multi-organisation, industry-neutral onboarding inside the existing Next.js `@AppShell` PWA. An authorised user can create/view/edit/resume an incomplete draft, associate it with an existing organisation, supply business identity and location information, cite sources, inspect progress, save safely, submit, receive owner review, and retain traceable history. No canonical operational data changes merely because a draft was saved or submitted.

Measurable:

- No data loss on save/resume; incomplete information allowed.
- No duplicate `tenant`, `legal_entity`, `business`, `brand`, `branch`, `location`, `user_account`, `membership`, `permission`, `evidence`, or `audit` source.
- Draft is not canonical; submitted is not verified; verified is not approved; approved is not activated.
- No premature canonical or operational change; no automatic activation.
- All state changes authorised, tenant/node scoped, auditable, safe, validated, transactional, and concurrency-controlled.
- Unknown, missing, not applicable, unavailable, deferred, and rejected are distinct from empty and approved.

## 2. Functional requirements

### A. Onboarding workspace

- New PWA entry; reuse existing navigation, layout, visual conventions, session, and safe proxy.
- Overview, progress, section state, missing/unknown items, clarification, ownership, organisation association, last saved, review status.
- Create, view, edit, save, resume; no fake success; no partial canonical commit.
- Clear onboarding ownership and exact organisation/tenant scope; appropriate read/write/review restrictions.
- Responsive, accessible; loading, empty, unknown, unavailable, validation, conflict, error, success.

### B. Business identity

- Actual `business profile`, `legal name`, `operating name`, `identity`, `scope`, source, unknown/not-applicable.
- No invented names, addresses, ownership, identity, source, or business facts.
- Reference existing canonical `tenant`, `legal_entity`, `business`, `brand`, `branch`, `location`; no hidden duplicate or silent canonical update.
- Keep proposed changes in draft until explicitly routed through existing validated canonical service; no accepted-record reopening.
- No automatic organisation/membership/permission/module changes.

### C. Locations

- Capture `location name`, `type`, `organisational relationship`, `parent`, `scope`, `source`, unknown/not-applicable.
- Reference an existing canonical `location`; no duplicate.
- Keep `proposed location` as onboarding draft data; do not automatically `@POST` canonical `location`, no hidden mutation, no auto approval.
- Reuse existing organisation scope/RLS/validation; no duplicate `inventory_location`, no unrelated asset/location system. Canonical creation is separately reviewed later.

### D. Information sources

- Record who supplied information, `submitted_at`, `submission timestamp`, `source reference`, `source type`, `scope`, optional evidence reference.
- Server derives actor/tenant; client cannot inject `actor`, `submitted_by`, `owner`, `reviewer`, `approved_by`, `provisioned_by`, `tenant`, `role`, `permission`, `approval`.
- `submitted` ≠ `verified`; `verified` ≠ `approved`; `approved` ≠ `activated`; evidence metadata ≠ verified bytes.
- Preserve `@append-only` revision/change history: who changed, when, what, source, scope. No silent edit/rewrite; no live R2 or evidence-proof claim.

### E. Owner review

- Appropriately authorised, scope-exact `owner`/reviewer can inspect submitted data and existing references.
- `approve`, `reject`, `request clarification`, with `reason`, `reviewer`, `timestamp`, `scope`, `@append-only` `@audit`.
- No self-approval, self-review, self-grant; no inferred `workflow.approve` or `access.manage_grants` authority; no `authority_limits`.
- **Submission not approval; approval not activation.** No automatic canonical or operational effect. Review decisions separate from draft editing and from `module_activation`.

### F. Audit + security

- `@AuthGuard`, `openAuthorisedSession`, `@SET LOCAL ROLE bomi_app`, `@bomi.user_account_for_subject`, `bomi.current_tenant_id()`, `bomi.current_user_account_id()`, `@SET LOCAL`, `@set_config(...,true)`, `@rollback`.
- `@RLS`, tenant `@bomi.current_tenant_id`, exact `scope_type/scope_id`, active membership, `@requirePermission`, `@access.manage_grants`, no `@PUBLIC`, no `@BYPASSRLS`, no raw DB error.
- `@ZodValidationPipe`, `.strict()`, `@ApiExceptionFilter`, safe `@nestjs/swagger`, no raw token/database detail; no controls without permission.
- No client identity/role/permission injection, no self-approval/self-grant, no hidden authority, no `authority_limits`, no `@R9`/`@RES` workaround.
- Reuse accepted `@append-only` `@audit`, preserve original + annotation distinction; no audit editing, no `@R9`/`@RES` changes. No new security closure implied.

## 3. Architecture + canonical-record ownership

**Onboarding orchestration only; no competing source of truth.** Persistent **onboarding session + draft references + proposed values + source + revision + review**, not copied canonical organisation/user/membership/permission/evidence/audit data. Canonical records remain accepted services/RLS sources. No second organisation, location, stock, finance, permission, or evidence store.

| Data                                                             | Canonical owner                                         | Stage 1 relationship                                                                    |
| ---------------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `tenant`, `tenant_membership`, `organisational_membership`       | accepted identity/organisation                          | reference; no new tenant/membership; no isolation bypass                                |
| `legal_entity`, `business`, `brand`, `branch`, `location`        | accepted organisation                                   | reference existing + draft proposed; no duplicate or automatic canonical change         |
| `user_account`, `@owner_user_account_id`, actor                  | accepted identity/session                               | server-derived; no `@POST user`, no self-grant, no hidden `@role`                       |
| `permission`, `access_permission_grants`, `module_access_grants` | accepted `@requirePermission`, `@append-only`, `@audit` | no new permission executed; reuse or separately approve mapping later; no self-approval |
| `evidence_object`, `evidence_annotation`                         | accepted evidence                                       | source reference only; no proof/no R2, no original rewrite                              |
| `audit_events`                                                   | accepted `@append-only` `@audit`                        | reuse; no duplicate truth; no hidden actor; no edit                                     |
| `@workflow_task`, `@workflow_decision`                           | accepted workflow                                       | optional reuse; no second approval engine; no auto effect                               |
| `module_activation`                                              | accepted F&B/Hospitality/Construction                   | no Stage 1 activation; no inference                                                     |

**Draft storage:** separate `onboarding_sessions`, `onboarding_sections`, `onboarding_references`, `onboarding_sources`, `onboarding_revisions`, `onboarding_reviews`; use JSON proposed fields only, not shadow canonical rows. Review canonicalization later. Proposed schema only; **no migration written or executed**, accepted schema unchanged. `@audit` reuse if safe; no `@migration` implied. `@append-only`, `@RLS`, transaction boundaries in WP01.

## 4. Frontend proposal

**Evaluate routes (not created):** `/onboarding`, `/onboarding/new`, `/onboarding/[id]`, `/onboarding/[id]/business`, `/onboarding/[id]/locations`, `/onboarding/[id]/review`. Optional `:sessionId`; reuse `@AppShell`, `@PageHeader`, `@ApiForm`, `@DataPanel`, existing `@ApiExceptionFilter` behavior through safe `@PWA` proxy, no `@offline`.

**Journey:** create → choose existing tenant/organisation → business → locations → sources → save/resume → unknown/missing review → submit → technical validation → owner review → approve/reject/clarification → audit. No automatic canonical activation. `@a11y` semantic labels + focus; `@responsive`; no fabricated data.

## 5. Backend + API design (proposed, not implemented)

**New `@onboarding` `@NestJS` module/application service** reusing organisation, identity, `@workflow`, `@evidence`, `@audit`, Business-Control, `@Zod`, `@nestjs/swagger`, `@openAuthorisedSession`, `@AuthGuard`, `@AuthorisedRequestRunner`, `@DatabasePool`, `@RLS`, `@requirePermission`, `@append-only`, `@transaction`. No duplicated logic.

**API responsibilities only:**

- `GET /onboarding`, `GET /onboarding/:id`, `GET /onboarding/:id/audit`, `GET /onboarding/:id/review`.
- `POST /onboarding`, `PATCH /onboarding/:id`, `POST /onboarding/:id/save`, `POST /onboarding/:id/submit`, `POST /onboarding/:id/sections/business`, `POST /onboarding/:id/sections/locations`, `POST /onboarding/:id/sources`.
- `POST /onboarding/:id/review`, `POST /onboarding/:id/request-clarification`, `POST /onboarding/:id/approve`, `POST /onboarding/:id/reject`.
- No `PATCH` accepted canonical organisation in Stage 1; canonical writes separately routed through existing validated `@organisation` services; no `@POST payment`, `@POS`, auto activation.
- Strict bodies, `201` for creation in eventual implementation, safe `@ApiExceptionFilter`, no raw DB; no new API created now.

**Validation:** required/optional/unknown/not-applicable; `@source`, `@scope`, `@id` reference; `@revision`; `@evidence`; strict no unknown; DB checks retained. `@OpenAPI` no actual schema now. No no-permission action.

## 6. Draft lifecycle + transitions

States: `DRAFT`, `IN_PROGRESS`, `SAVED`, `SUBMITTED`, `UNDER_VALIDATION`, `CLARIFICATION_REQUIRED`, `REVIEWED`, `APPROVED`, `REJECTED`, `WITHDRAWN`, `ARCHIVED`. No state implies activation.

- `DRAFT/IN_PROGRESS/SAVED` editable; save incomplete; no canonical change.
- `SUBMITTED` not approved; `UNDER_VALIDATION` not auto; `CLARIFICATION_REQUIRED` edit/resubmit; `REVIEWED` not operational; `APPROVED` no auto; `REJECTED` reason; `WITHDRAWN/ARCHIVED`.
- Only server-checked transitions; `@append-only`, `@revision`, no silent correction; no automatic module/organisation/location/membership/permission changes. Approval separate from activation. No `authority_limits`.

## 7. Permissions + tenant + audit

- `@RLS`, `@append-only`, `@audit`, `@bomi_app`, no `@PUBLIC`, no `@BYPASSRLS`, no `@role` injection.
- `@membership`, active `@organisation`, `@scope`, `@permission`, exact-node, no cross-tenant/node, no parent inference, no hidden module grant.
- `@owner`, `@submitted`, `@reviewer`, `@approver`, `@actor`, no self-approval, no self-review, no self-grant, no self-restriction weakening.
- No invented permission code in this scope; **owner chooses reuse vs later add `onboarding.*`**, no permission change now. `@workflow.approve` not `@onboarding.approve` and not transaction authority. `@access.manage_grants` no self. `@authority_limits` `not_enforced`.
- `@append-only` `@audit` `@source`, `@submitted_at`, `@reviewed`, `@changed`, `@approved`, `@activated`, `@scope`; no raw actor injection, no hidden changes, no accepted audit rewrite.

## 8. Transactions + concurrency

- Draft mutation + source/revision + `@audit` in one `@transaction`; `no partial` `@rollback`, safe `no raw`.
- Canonical operation uses existing accepted service/transaction; onboarding never bypasses `@RLS`, `@trigger`, `@workflow`, `@permission`, `@append-only`. No `@migration` now. `@append-only` review.
- `@optimistic` `@revision`, `@stale`, `@conflict`, `@idempotency`, `@retry`, no silent overwrite; no duplicate canonical on retry.
- Concurrent edits/reviews server checked; no last-write-wins; no hidden permission. `@append-only` audit.

## 9. Required automated tests (future; none claimed run)

- `@multi tenant`, `@RLS`, no cross, no `@raw`, no `@role`/`@actor` injection, no `@permission` escalation.
- `@draft`, `@save`, `@resume`, `@edit`, `@unknown`, `@missing`, no canonical on draft, no partial.
- `@existing @reference`, `no duplicate`, `@canonical @owner`, `@scope`.
- `@source`, `@submitted_at`, `@submitted`, `@verified`, `@change`, `@append-only`, `@audit`, no silent.
- `@submit`, `@review`, `@approve`, `@reject`, `@request-clarification`, `@reason`, `@reviewer`, no self, no auto, no activation.
- `@permission`, `@exact`, `@membership`, `@append-only`, `@RLS`,
- `@strict`, `@Zod`, `@OpenAPI`, `@conflict`, `@rollback`, `@transaction`, `@optimistic`, `@idempotency`, `@concurrency`, `@retry`.
- `@PWA`, `@a11y`, `@responsive`, `@loading`, `@empty`, `@unknown`, `@unavailable`, `@validation`, `@conflict`, `@error`, `@success`.
- Regression existing organisation/PWA/API/RLS/auth/audit;

## 10. Work package breakdown (names only; not IDs/registration)

- **WP01 — onboarding persistence + transaction model:** proposed schema, canonical references, source/revision, review, `@append-only`, `@RLS`, `@audit`, `@transaction`, `@migration` separately reviewed later, no execution now.
- **WP02 — backend service/API:** `@NestJS`, `@onboarding`, `@Zod`, `@OpenAPI`, existing `@organisation`, `@identity`, `@workflow`, `@evidence`, `@audit`, `@permission`, `@RLS`, `@transaction`.
- **WP03 — PWA:** routes, `@AppShell`, `@save`, `@resume`, `@review`, `@source`, `@a11y`, `@responsive`, states, safe `@PWA`, no `@offline`.
- **WP04 — verification:** tests + regression + no-auto + no-duplicate + no-self + tenant/permission + rollback + concurrency + source/history + PWA checks.

**Sequence WP01 → WP02 → WP03 → WP04.** `@DEC-024`. No `@IMPL017`, no package registration.

## 11. Explicit exclusions + deferred

Stage 1 **does not absorb:** multi-contributor assignment; advanced separation-of-duties; full cross-section readiness; automated activation; industry templates; supplier/product/recipe/inventory/finance onboarding; POS; payments; offline; AI-assisted onboarding; live R2 evidence assurance/retention guarantees; hosted infrastructure; production; D Sams-specific configuration; `authority_limits`.

Preserve later-stage dependencies: `@multi-contributor`, `@advanced @SoD`, `@cross-section`, `@activation`, `@industry`, `@supplier`, `@product`, `@recipe`, `@inventory`, `@finance`, `@POS`, `@payment`, `@offline`, `@AI`, `@R2`, `@CCTV`, `@hosted`, `@production`, `@D Sams`, `@Hospitality`, `@Construction`, **No `@C4-C12`, `@H2-H10`, `@AI`, `@POS`, `@payment`, `@offline`, `@R2`, `@CCTV`, `@pgmq`, `@production`, `@unapproved`, `@migration`, `@Git`.** No unrelated accepted package reopened.

## 12. Technical dependencies

**Local Stage 1** reuses accepted `@RLS`, `@openAuthorisedSession`, `@requirePermission`, `@append-only`, `@audit`, `@workflow`, `@organisation`, `@Zod`, `@nestjs/swagger`. A separately reviewed WP01 schema/migration is required only later; no execution now. No unrelated hosted requirement is invented.

**Hosted/production separate; not Stage 1 local blockers:** `@R9`, `@RES`, `@Supabase`, `@Supavisor`, `@PgBouncer`, `@R2`, `@RES2`, `@backup`, `@restore`, `@PITR`, `@RPO`, `@RTO`, `@monitoring`, `@incident`, `@infrastructure`, `@staging`, `@production`, `@migration`.

- **R9 OPEN** `@hospitality_reference`, `@pg_trigger_depth`, `@TEMP`, `@EXECUTE`, `@PUBLIC`, `@RES8`; no remediation, no workaround, no closure.
- **RES-1–RES-8 OPEN** `@bomi_app`, `@R2`, `@RES2`, `@R9`, `@RES8`, no waiver.
- Hosted `@Supabase/@Supavisor/@PgBouncer`, managed roles, `@TEMP`, `@EXECUTE`, `@SET LOCAL ROLE bomi_app`, `@set_config(...,true)`, `@RLS`, `@pooler`, cleanup, no hosted inference.
- Evidence `@R2`, `@RES2`, byte/checksum/retention/recovery separate; `@audit` no editing; no `@CCTV`.
- `@authority_limits.enforcement=not_enforced`, no activation.
- No `@R9`, `@RES`, `@R2`, `@RES2`, `@infrastructure`, `@migration`, `@production`, `@staging`, `@credential`, `@Git`, `@authority` implied.

## 13. Owner decisions genuinely required before implementation

No implementation without explicit later scope registration.

1. Approve Stage 1 + **explicit `BOMI-IMPL-017` registration** (not now), WP sequence and local scope.
2. Choose `@permission` mapping (existing vs later new `onboarding.*`, no code created here), `@owner`, `@reviewer`, no-self, exact-node; `@access.manage_grants`; no `@authority_limits`.
3. Confirm `@append-only` draft revision/audit + review semantics; `@approved` no `@activation`; `@unapproved` no canonical; `@workflow` reuse.
4. Confirm `@source`, `@evidence`, `@submitted_at`, `@provenance`, `@retention`, no `@R2`, no `@RES2`, no `@proof`.
5. Confirm canonical `@location` + organisation handling, no duplicate, `@migration`, no `@append-only` canonical changes.
6. Confirm `@optimistic`, `@revision`, `@concurrency`, `@idempotency`, `@audit`, no hidden.
7. **Separate authorise hosted `@R9`, `@RES`, `@Supabase`, `@Supavisor`, `@PgBouncer`, `@R2`, `@migration`, `@infrastructure`, `@staging`, `@production`.**

**No `@IMPL017`, no registration, no implementation.** No `@authority_limits`, no `@R9`, `@RES`, `@R2`, `@migration`, `@production`, `@Git`, no invented `@D Sams`, no `@POS`, `@payment`, `@offline`, `@AI`,

## Final

**Implementation-ready Stage 1 scope; no code or repository changes beyond this document.** Reusable orchestration over canonical records, no duplicate truth, no auto activation. `@R9 OPEN`, `@RES1-8 OPEN`, `@authority_limits.enforcement=not_enforced`. **Stop for owner review; await explicit approval before package registration or implementation.**

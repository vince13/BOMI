# BOMI-IMPL-017 — Reusable Business Onboarding Foundation

**Date:** 7 December 2026. **Status: OWNER-ACCEPTED (C-18, 7 Dec 2026).** WP01 ACCEPTED BY PROJECT OWNER (6 Dec 2026). WP02–WP04 OWNER-ACCEPTED (7 Dec 2026). Package acceptance: `docs/implementation/BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md`. Final evidence: `docs/implementation/BOMI-IMPL-017-FINAL-SCOPE-RECONCILIATION-001.md` §12.7. No accepted IMPL-001–016 record changed; no `BOMI-IMPL-018`. **DEC-024** concurrent design / sequential implementation.

**C-18 acceptance is not production-readiness certification.** Open platform residuals remain: **R9**, **RES-1–8**, **R2/RES-2**; `authority_limits.enforcement = not_enforced`; **P1-001** / **P1-003**; Playwright **mac13** limitation. Stage 1 sequential work packages **WP01→WP02→WP03→WP04 are complete and owner-accepted** — no further registered WPs under Stage 1 §10.  

**Package closure programme (7 Dec 2026):** `BOMI-IMPL-017-PACKAGE-CLOSURE-CONSOLIDATED-001.md` (authoritative closure matrix); `BOMI-IMPL-017-PACKAGE-CLOSURE-REVIEW.md` (**NOT ACCEPTANCE-READY**); migration review `BOMI-IMPL-017-MIGRATION-INDEPENDENT-REVIEW-001.md`; execution plan `BOMI-IMPL-017-MIGRATION-EXECUTION-PLAN-001.md` (**STOP before shared/live**); hosted plan `BOMI-IMPL-017-HOSTED-ASSURANCE-PLAN-001.md`; residuals `BOMI-IMPL-017-RESIDUAL-RECONCILIATION-001.md`.

**Authoritative scope:** `docs/implementation/BOMI-REUSABLE-BUSINESS-ONBOARDING-STAGE-1-SCOPE-001.md`. Owner approved Stage 1 and registration + governance updates only. Separate explicit implementation authorisation is required before WP01.

## Package + scope

Reusable multi-tenant, multi-organisation, industry-neutral onboarding **orchestration** inside the existing PWA. Persistent incomplete draft; business identity/organisation/location; canonical references; source; `@append-only` revision; owner review; safe `@audit`; no competing source of truth. No D Sams-specific configuration, industry-only design, POS, payment, offline, AI, live R2, hosted, production, or `authority_limits`. No code/migration/API/permission change now.

## Four work packages + exact order

**WP01 → WP02 → WP03 → WP04.** Work packages are not separate IMPL packages.

| WP       | Scope                                                                                                                                                                                                                                                                                                                     | Dependencies                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| **WP01** | Persistent onboarding draft model; canonical references; source; revision + review records; transaction design; `@RLS`; `@audit`; proposed migration own design/review; no execution now. **ACCEPTED BY PROJECT OWNER.** See `BOMI-IMPL-017-WP01.md`.                                                                     | owner accepted; migration separate review |
| **WP02** | `@NestJS` services; onboarding APIs; strict `@Zod`; integration with existing `@organisation`, `@identity`, `@workflow`, `@evidence`, `@audit`, Business-Control; `@nestjs/swagger`, `@RLS`, `@requirePermission`, `@append-only`, `@transaction`. **OWNER-ACCEPTED.** See `BOMI-IMPL-017-WP02.md`, `BOMI-IMPL-017-WP02-OWNER-ACCEPTANCE-001.md`. | WP01 accepted                             |
| **WP03** | Responsive accessible PWA; `@AppShell`; routes; save/resume; source; review; `@a11y`; states; no `@offline`. **OWNER-ACCEPTED.** See `BOMI-IMPL-017-WP03.md`, `BOMI-IMPL-017-WP03-OWNER-ACCEPTANCE-001.md`.                                                                                                                                                  | WP01 + WP02 (accepted)                               |
| **WP04** | Security/integrity/regression: `@concurrency`, `@rollback`, `@transaction`, no-self, no-duplicate, no-auto, no-unapproved, `@RLS`, `@append-only`, `@audit`, `@OpenAPI`, `@Zod`, `@PWA`; existing regression. **OWNER-ACCEPTED.** See `BOMI-IMPL-017-WP04.md` §10, `BOMI-IMPL-017-WP04-OWNER-ACCEPTANCE-001.md`.                                                                                                              | WP01–WP03 (accepted)                                 |

## Four owner-approved design rules

1. **Draft + revision integrity:** drafts remain editable; `@append-only`, historically traceable submitted revisions + review decisions; no silent correction.
2. **Canonical-record protection:** saving onboarding never silently creates, duplicates, or overwrites canonical organisation/location records; no hidden organisation, location, membership, permission, or module change; existing validated services remain canonical.
3. **Approval + activation separation:** submitted, verified, approved, activated are distinct; submission is not approval; approval does not automatically activate a business; no `@unapproved`, no `authority_limits`, no `@R9`/`@RES`/`@R2` effect.
4. **Evidence integrity:** evidence metadata is not proof that a file was uploaded, verified, or securely retained; no byte, checksum, R2, `@RES2`, retention/recovery claim; no original/annotation rewriting.

## Security + canonical architecture

Reuse `@AuthGuard`, `openAuthorisedSession`, `@bomi_app`, `@bomi.user_account_for_subject`, `@SET LOCAL ROLE bomi_app`, `@set_config(...,true)`, `@rollback`, `bomi.current_tenant_id`, `bomi.current_user_account_id`, active `@membership`, `@RLS`, `@exact-node`, `@requirePermission`, `@access.manage_grants`, `@append-only`, `@audit`, `@workflow`, `@Zod`, `@ApiExceptionFilter`, `@nestjs/swagger`. **No parallel permission system.** No client actor/tenant/owner/submitted/provisioned/approved/reviewed/role injection; no self-approval/self-grant; no hidden authority; no raw DB; no `@PUBLIC`. `@authority_limits.enforcement=not_enforced`.

## Dependencies

Accepted IMPL-001–016; `@organisation`, `@identity`, `@workforce`, `@workflow`, `@evidence`, `@audit`, `@reporting`, `@food_and_beverage`, `@hospitality`, `@construction`, Business-Control, operational PWA, `@RLS`. No accepted package reopened; no H2–H10 or C4–C12; no unrelated deferred.

**Hosted `@R9`, `@RES`, `@Supabase`, `@Supavisor`, `@PgBouncer`, `@R2`, `@RES2`, `@backup`, `@restore`, `@PITR`, `@RPO`, `@RTO`, `@monitoring`, `@incident`, `@infrastructure`, `@staging`, `@production`, `@migration`, `@credential` separate.**

## Explicit exclusions

No application code; no schema/migration create/execute; no SQL shared/live; no API/permission behaviour; no infrastructure/credential; no hosted; no staging/production; no Git; no `@D Sams`; no `@R9`/`@RES` close/waive; no `authority_limits`. Later multi-contributor/advanced-SoD, cross-section readiness, activation, industry templates, supplier/product/recipe/inventory/finance, POS/payment, offline, AI, live R2/CCTV, unrelated modules deferred.

## Owner approval + registration

Owner approved scope + `BOMI-IMPL-017`; registered in `docs/implementation/implementation-register.md`, `docs/implementation/approval-register.md`. **WP01–WP04 owner-accepted; package OWNER-ACCEPTED (C-18).** Shared/live migration execution beyond recorded hosted evidence still requires separate authorisation where applicable.

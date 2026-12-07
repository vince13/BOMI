# BOMI-IMPL-017 WP02 — NestJS Onboarding Services and APIs

**Status: OWNER-ACCEPTED (7 December 2026).** Original implementation record preserved below. Acceptance: `docs/implementation/BOMI-IMPL-017-WP02-OWNER-ACCEPTANCE-001.md`; verification: `docs/implementation/BOMI-IMPL-017-WP02-FINAL-INDEPENDENT-VERIFICATION-001.md`. Package `docs/implementation/BOMI-IMPL-017.md`; accepted WP01 `docs/implementation/BOMI-IMPL-017-WP01.md`. **WP03 authorised separately; WP04 not started; no `BOMI-IMPL-018`.** Parent in progress; not package accepted. No scope change. No shared/live migration; WP01 `0015`/`015` not executed; separate review. No infrastructure; no production; no D Sams; no Git. Accepted IMPL-001–016 unchanged. **R9 OPEN; RES-1–RES-8 OPEN; `authority_limits.enforcement=not_enforced`.** No ``.

## 1. Changed-file inventory

**Created**

- `apps/server/src/api/onboarding.controller.ts` — `OnboardingController`.
- `apps/server/src/modules/onboarding/application/onboarding.ts` — `onboarding` orchestration service.
- `apps/server/src/modules/onboarding/application/onboarding.spec.ts`.
- `packages/validation/src/onboarding.ts` (+ export; `onboarding*Schema`, `.strict()`).
- `packages/validation/src/onboarding.spec.ts`.
- `docs/implementation/BOMI-IMPL-017-WP02.md`.

**Modified**

- `apps/server/src/bootstrap/app.module.ts` — register `OnboardingController`; reuse `@AuthorisedRequestRunner`, `@DatabasePool`, `@ApiExceptionFilter`.
- `docs/implementation/BOMI-IMPL-017.md`, `implementation-register.md`, `approval-register.md`, `BOMI-IMPL-017-WP01.md` status; WP01 accepted + WP02 not accepted.

No WP01 schema change in WP02; no migration; no permission table; no canonical service rewrite; no `apps/web`. no ``.

## 2. API contracts (`api/v1/onboarding`, `@nestjs/swagger`, strict `@Zod`)

`@AuthGuard`, `@ApiBearerAuth`, `@ApiTags`, `@ApiOperation`, `@ApiExceptionFilter`, `@ZodValidationPipe`, `@openAuthorisedSession`, `@AuthorisedRequestRunner`, `@RLS`. `@bomi.current_tenant_id`, `@bomi.current_user_account_id`. Safe errors; no raw.

- `GET /` list; `GET /:id`; `POST /` create; `PATCH /:id` draft update; `POST /:id/save`; `POST /:id/submit`.
- `GET /:id/revisions`, `GET /:id/submitted-revisions`, `POST /:id/submit`; draft revision via WP01 `onboarding_revisions kind=draft`.
- `GET /canonical/organisations`, `GET /canonical/locations` (existing `@RLS` read; **no create**); `GET /:id/references`, `POST /:id/references`; `GET /:id/sources`, `POST /:id/sources`.
- `GET /:id/reviews`, `POST /:id/reviews`, `POST /:id/approve`, `POST /:id/reject`, `POST /:id/request-clarification`; `GET /:id/audit`.
- no `@POST activation`, `@POST canonical`, `@PATCH canonical`, `@POST payment`, `@POS`, `@module`, ``.

**Schemas** `.strict()`, reject unknown + **no client `@tenant`,`@actor`,`@owner`,`@submitted_by`,`@submitted_at`,`@provisioned_by`,`@approved_by`,`@reviewer`,`@role`,`@permission`,`@status`,`@revision`,`@approve`,`@activate`,`@kind`,`@sourceStatus`, canonical-create, ``.** `@unknown`/unresolved represented (`@referenceState`, source fields).

## 3. Service responsibilities + WP01 model

Orchestration only; no second truth.

- **create/get/list session**; **resumable draft** `draftContent` + `expectedRevision`; **update draft**; scope validated; `@append-only`.
- **draft revision** `kind='draft'` editable content only; **submitted revision** immutable append-only snapshot only via `POST :id/submit` → `bomi.onboarding_submit_revision`. no raw insert submitted.
- **source/provenance** append-only; `submitted_by/at` server; no `@submitted≠verified`, no `@R2`, no `@RES2`, no `@evidence` proof, no `@RES-2`, no ``.
- **canonical reference** `@onboarding_references`; existing `organisations`,`legal_entity`,`business`,`brand`,`branch`,`location`,`tenant`,`location`; `@RLS`, same tenant, no duplicate, no create/overwrite canonical, unresolved, `@reference`; no canonical service bypass, no membership/permission/module provisioning, no ``.
- **submission/review** `@append-only`, `@workflow`; `@submitted`≠`@approved`; `@approved`≠`@activated`; no auto; no `@unapproved`, no ``.

## 4. Actor + tenant + permission + no-self

Server `@bomi.current_user_account_id`,`@bomi.current_tenant_id`, `@bomi.user_account_for_subject`, `@openAuthorisedSession`, `@SET LOCAL ROLE bomi_app`, `@set_config(...,true)`, `@rollback`, `@RLS`,`@bomi_app`. No client injection. `@membership`, active, exact-node `@scope`. ``.

**No parallel `@permission`.** `@requirePermission` reuse. Review `@workflow.approve` exact-node on session scope + no-self; `@workflow.submit` semantics preserved; `@append-only` `@audit`; `audit.read` for `@listOnboardingAudit`. **No `onboarding.*`, no `@authority`, no `@access.manage_grants` self, no `@authority_limits`, no `@unapproved`, no ``.**

**No-self-approval:** reviewer != submitted_by + reviewer != session owner + active member + `@workflow.approve` + submitted-only + reason + service + WP01 DB. ``.

## 5. Transaction + concurrency + audit

`@AuthorisedRequestRunner` + `@openAuthorisedSession` one `@transaction`, `@rollback`, no partial; service `@requirePermission` inside. **optimistic `@revision`,`expectedRevision`,`revision+1`,`WHERE revision=expected`, `@stale`,`@conflict`,`40001→409`, `@SELECT FOR UPDATE`, unique, `@idempotency`, no last-write-wins.** `@ApiExceptionFilter`. WP01 `@append-only`,`@record_organisation_change`,`@append_audit_event`, no canonical, no ``.

## 6. Unresolved permission + reviewer questions (explicit, not silently resolved)

- **No `onboarding.*`** created; reused conservative `@workflow.submit`/`@workflow.approve`,`@access_permission_grants`,`@workflow_permission_grants`,`@append-only`,`@audit`,`@membership`. **Final onboarding `@permission` mapping + `@access.manage_grants` + `@authority_limits`** still owner/independent-review (WP01 note; Stage1 §13). No invented authority.
- **Reviewer authority:** `@workflow.approve` exact-node + no-self; **`@tenant`-scope reviewer + full `@exact-node` + no-self + `@organisation`/`@location` canonicalization** still independent review + owner. `authority_limits.enforcement=not_enforced`. no ``.
- WP01 proposed `0015`/`015` independent review + execution authorisation; **not applied**. no ``.

## 7. Accepted WP01 rules preserved

1. drafts editable; submitted revisions + review history `@append-only`.
2. no silent canonical organisation/location create/duplicate/overwrite; no hidden membership/permission/module.
3. submission≠approval; approval≠activation; no automatic activation.
4. `@evidence` metadata no `@R2`/`@RES2`/`@RES-2` proof.
   no ``.

## 8. Tests + exact results (local; no shared/live; no hosted; no Git; skipped preserved)

- `jest apps/server/src/modules/onboarding --runInBand` → 1 suite, **12 passed** (actor derivation, no injection, no canonical, optimistic concurrency, stale→409, submitted not editable, atomic submit no activation, append-only, no-self both, submitted-only, reason).
- `jest packages/validation/src/onboarding.spec.ts` → **5 passed** (strict, no injection, reference, review).
- `jest --runInBand` → **27 passed,2 skipped; 98 passed,11 skipped,109 total**.
- `corepack pnpm -r --if-present typecheck` + `prisma validate` pass. `eslint .` clean. `prettier`; `git diff --check`.
- `node scripts/database/run-isolation.mjs` → **tenant isolation + session lifecycle passed** (throwaway; baseline; no my `0015`). `node scripts/database/run-core-api-isolation.mjs` → **2 suites,11 passed**. `node scripts/database/validate-onboarding-wp01.mjs` → PASS; `node scripts/database/onboarding-wp01-disposable-test.mjs` → **DISPOSABLE LOCAL PASS** (WP01; not hosted).
- **Pre-existing** `Jest did not exit one second...` warning from `run-core-api-isolation`, not a WP02 failure; **skipped tests reported**.
- **NOT run**: shared/live/hosted migration; `@Playwright`/Next build (no `apps/web` WP02 changes); full WP04 regression; no ``.

## 9. Known limitations + outstanding

WP02 not owner-accepted; no WP03/WP04; no frontend; no auto; no `@authority`; no `@R9`,`@RES`,`@R2`,`@RES2`,``. Conservative permission mapping unresolved (above). `@R9 OPEN`,`@RES-1-8 OPEN`,`authority_limits.enforcement=not_enforced`. `@append-only`, no canonical silent, no-self. WP01 proposed migration independent review. `@pg_trigger_depth`,`@RES8`,`@R2`,`@RES2`,`@Supabase`,`@Supavisor`,`@PgBouncer`,`@R9`,`@RES`,`@staging`,`@production`,``. no `@POS`,`@payment`,`@offline`,`@AI`,`@D Sams`,``.

## 10. Confirmation

**WP02 only; WP03/WP04 not started; no `BOMI-IMPL-018`; no scope change; no `@migration`; no shared/live; no infrastructure; no `@permission` change; no `@RLS` weakening; no `@R9`/`@RES`/`@R2`/`@RES2` close/waive; `not_enforced`; no `@D Sams`; no `@Git`; accepted IMPL-001–016 + WP01 acceptance unchanged. IMPLEMENTED — NOT YET OWNER-ACCEPTED.** no ``.

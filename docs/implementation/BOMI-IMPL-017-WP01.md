# BOMI-IMPL-017 WP01 — Persistent Reusable Business Onboarding Foundation

**Status: ACCEPTED BY PROJECT OWNER — WP01 ACCEPTED.** Owner recorded acceptance 6 December 2026; original implementation report + technical findings + test results + limitations + exceptions + outstanding decisions preserved; no history rewrite. Parent `BOMI-IMPL-017` in progress; WP02 authorised separately; no package acceptance; no WP03/WP04. Package `docs/implementation/BOMI-IMPL-017.md`; scope `docs/implementation/BOMI-REUSABLE-BUSINESS-ONBOARDING-STAGE-1-SCOPE-001.md`. **WP01 only; no WP02/WP03/WP04. No onboarding API/frontend.** No `@migration` executed against shared/live; proposed migration authored, independent review + separate authorisation required. No code-permission change; no `@R9`/`@RES`/`@R2` closure; **R9 OPEN; RES-1–RES-8 OPEN; `authority_limits.enforcement=not_enforced`.** No `@D Sams`, no Git, no infrastructure, no production. Accepted **IMPL-001–016 unchanged**. No `@BOMI-IMPL-018`.

## 1. Files created / modified

**Created**

- `database/migrations/0015_onboarding_foundation.sql` — proposed additive migration (ordering after `0014_r9_hardening.sql`; not executed on shared/live; not part of committed `run-isolation` harness).
- `database/policies/015_onboarding_rls.sql` — proposed RLS policy (apply after 0015; not executed on shared/live).
- `scripts/database/validate-onboarding-wp01.mjs` — **structural validation without execution** (no DB contact, no SQL run, no Git).
- `scripts/database/onboarding-wp01-disposable-test.mjs` — **throwaway disposable local** Postgres verification (Docker, fresh cluster, applies baseline + proposed 0015 + 015, invariant checks, drops; not shared/live/hosted proof).
- `tests/onboarding-wp01-structural.spec.ts` — Jest wrapper for structural validator.
- `docs/implementation/BOMI-IMPL-017-WP01.md`.

**Modified**

- `database/prisma/schema.prisma` — additive `OnboardingSession`, `OnboardingRevision`, `OnboardingReference`, `OnboardingSource`, `OnboardingReview` + relations/back-references; **not applied**; `prisma validate` passes. No existing model/field removed; no permission/audit/canonical change.
- `docs/implementation/BOMI-IMPL-017.md` — WP01 status `IMPLEMENTED — NOT YET OWNER-ACCEPTED`; no package acceptance.
- `docs/implementation/implementation-register.md`, `docs/implementation/approval-register.md` — WP01 status note; `BOMI-IMPL-017` remains `REGISTERED`/`NOT IMPLEMENTED` at package level; no new identifier; no `BOMI-IMPL-018`.

## 2. Data model + relationships

**Orchestration only; no competing source of truth.** Minimal additive tables in `public`, `bomi` functions; reuse existing canonical + audit + evidence + workflow. No new canonical organisation/location, no membership, no permission, no module activation, no evidence, no audit store, no parallel approval engine.

- `onboarding_sessions`: `id`, `tenant_id→tenants`, `scope_type` (`tenant|legal_entity|business|brand|branch|location`), `scope_id` (NULL only `tenant`), `organisation_id→organisations` (nullable unresolved, canonical, same tenant), `owner_user_account_id→user_accounts` (server-set active member), `status`, `revision bigint`, `draft_content jsonb`, `created_at`,`updated_at`, `UNIQUE(tenant_id,id)`. Canonical organisation scope uses `bomi.organisation_scope_exists`; no duplicate.
- `onboarding_revisions`: `tenant_id`, `session_id→onboarding_sessions(tenant_id,id)`, `revision_number`, `kind` (`draft|submitted`), `content jsonb`, `created_by`, `created_at`, `submitted_by`, `submitted_at`, `UNIQUE(tenant_id,id)`, `UNIQUE(tenant_id,session_id,kind,revision_number)`. `submitted` requires submitted_by/at; draft not.
- `onboarding_references`: `tenant_id`, `session_id`, `reference_type` (`organisation|tenant|legal_entity|business|brand|branch|location`), `reference_id`, `reference_state` (`resolved|unresolved|unknown`), `unresolved_detail`, `created_by`, `created_at`, `FOREIGN KEY`. Canonical validated read-only; **unresolved = `unresolved`/`unknown` + NULL id + detail; no canonical creation**; partial unique `resolved`. Append-only.
- `onboarding_sources`: `tenant_id`, `session_id`, `revision_id?`, `source_type`, `source_scope`, `source_reference`, `source_supplier`, `submitted_by` (server actor), `submitted_at` (server), `evidence_object_id→evidence_objects(tenant_id,id)`, `created_at`. Append-only; no source status self-verified. `@append-only`.
- `onboarding_reviews`: `tenant_id`, `session_id`, `revision_id`, `decision` (`approve|reject|request-clarification`), `reason`, `reviewer_user_account_id` (server actor), `reviewed_at`, `scope_type`,`scope_id` (snapshot), `created_at`. Append-only. `@append-only`.
- **Reuse `audit_events`** append-only via `bomi.record_organisation_change()` + `bomi.append_audit_event` conventions; no second audit. **Reuse `evidence_objects`**; evidence metadata no `@R2`/`@RES2` proof. **Reuse `workflow_permission_grants`** + `workflow.submit/approve`.

## 3. Draft / submission / revision / review lifecycle

**Draft** `onboarding_sessions.draft_content` editable; `@append-only` audit; no canonical effect. Incomplete allowed; unknown/not-applicable distinct. `kind='draft'` revision content editable (only content; tenant/id/session/revision_number/kind/created__/submitted__ immutable).

**States** distinct: `draft`, `in_progress`, `saved`, `submitted`, `under_validation`, `clarification_required`, `verified`, `reviewed`, `approved`, `rejected`, `withdrawn`, `archived`, `activated`. **draft/submitted/verified/approved/activated distinct. Submission not approval; verified not approved; approved not activated; `activated` never set automatically; no module activation; no `@unapproved`.** `approved→activated` is an explicit separate later transition; **no trigger sets it in WP01.**

**Submitted revisions** immutable append-only snapshot (`kind='submitted'`); `submitted_by`/`submitted_at` server-derived; no silent rewrite; corrections append new submitted revision; `@append-only` audit. **Review decisions** `@append-only`, no self-approval, `reason` required for reject + request-clarification; submitted-only; review not activation.

**State transitions server-side** `bomi.onboarding_session_transition`; only allowed transitions; `approved` no auto; `@rejected`,`@clarification_required`,`@withdrawn`,`@archived`. `submitted` content immutable.

**Atomic submit** `bomi.onboarding_submit_revision(tenant,session,expected_revision)` (`SECURITY INVOKER`): `SELECT … FOR UPDATE`, `bomi.is_active_member`, scope check, `revision=expected_revision`, snapshot insert + `status='submitted'` + `revision+1`, `WHERE revision=expected`, `40001` on conflict; **one transaction; rollback on any failure; no partial**.

## 4. Canonical-record reference strategy

- `tenant_id` always `bomi.current_tenant_id()`; no client `@tenant`.
- organisation scope references existing `organisations`, `legal_entity`,`business`,`brand`,`branch`,`location`, `tenant`; same tenant; `bomi.organisation_scope_exists`.
- `onboarding_references` explicit `@reference`; **no duplicate; no hidden create; no silent `@POST`/`@PATCH` canonical `@organisation`/`@location`; no membership/permission/module change; canonical writes go through existing validated services; no append-only canonical rewrite; no `@R2`.**
- **Unresolved references**: `reference_state=unresolved|unknown`, `reference_id NULL`, `unresolved_detail`; no canonical creation.
- Saving draft **never** creates/duplicates/overwrites canonical. Verified counts in disposable test: no canonical/permission/audit-count change.

## 5. RLS, tenant isolation, audit

`@RLS` `ENABLE`+`FORCE ROW LEVEL SECURITY`; `REVOKE ALL FROM PUBLIC`; `GRANT... TO bomi_app` only; no `PUBLIC`, `@no @BYPASSRLS`, `@no @raw`, `@no @role`, ``, no `SET LOCAL ROLE` reliance; `@append-only`.

- `tenant_id=bomi.current_tenant_id()`, `bomi.is_active_member`, `@bomi.user_account_for_subject`, `bomi.current_user_account_id`, `@bomi.current_tenant_id`, `@set_config(...,true)`, `@SET LOCAL ROLE bomi_app`, `@rollback`, **`@openAuthorisedSession`**, `@AuthGuard`, `@RLS`, no client injection, **no client `@actor`/`@tenant`/`@owner`/`@submitted`/`@provisioned`/`@approved`/`@reviewed`/`@role`/`@permission`**.
- Server-derived `owner`, `created_by`, `submitted_by`, `reviewer`, `tenant`, `submitted_at`, `reviewed_at`. `@CURRENT_USER='bomi_app'`.
- exact-node `@scope_type`+`@scope_id` `bomi.organisation_scope_exists`; no parent inheritance; `@membership` active.
- **No parallel `@permission`.** No `onboarding.*`. Conservative reuse: `@append-only`, `@audit`, active member + scope + owner for drafts; `@workflow.approve` **exact-node** reviewer authority; `@workflow.submit` reuse where applicable; no `@self-approval`, no `@self-review`, no `@self-grant`, no `@access.manage_grants` self, `@authority_limits.enforcement=not_enforced`, no `@authority`.
- **No `@R9`, `@RES`, `@R2`, `@RES2` workaround; `@pg_trigger_depth`, `@pgmq`, `@TEMP`, `@EXECUTE`, `PUBLIC`, `@RES8`, `@bomi_app`,`@bomi_login`,`@bomi.hospitality_record`,`@hospitality_reference`,`@SET LOCAL ROLE bomi_app`,`@set_config(...,true)`,`@pooler`,`@PgBouncer`,`@Supavisor`,`@Supabase`,`@R9` unchanged.**
- **Audit**: `@append-only` `@audit_events`, `@record_organisation_change`, no direct insert, no `@reject_direct_audit_insert` bypass, no editing, `@source`,`@submitted_at`,`@reviewed`,`@changed`,`@approved`,`@activated`,`@scope`.

### Explicit owner + independent-review flags (not silently decided)

- **Final permission mapping is NOT decided here**: conservative existing `@organisation`, `@workflow.submit`, `@workflow.approve`, `@append-only`, `@audit`, `@membership` reuse vs later `@onboarding.*`; `@access.manage_grants`; no `@authority_limits`. Owner decision (Stage1 §13 #2). No code created.
- **Reviewer authority conservative**: `@workflow.approve` exact-node + no-self for non-tenant scope. **Tenant-scope reviewer rule + full `@exact-node` owner policy + `@organisation`/`@location` canonicalization** require independent security review + owner (Stage1 §13). No `@unapproved`,
- **No-self-approval**: reviewer != submitted_by + reviewer != session.owner + active member + authorised; no `@self-approval`,

## 6. Transaction integrity + concurrency

- `@transaction`, `@append-only`, `@rollback`, `@no partial`, no silent ``. `@bomi.user_account_for_subject`, `@set_config(...,true)`, `@SET LOCAL`, `@SET LOCAL ROLE bomi_app`, `@openAuthorisedSession`, `@DatabasePool`, `@AuthorisedRequestRunner`, `@pooler` `@PgBouncer`/`@Supavisor`, `@RLS`.
- `revision` optimistic concurrency `+1`; caller `UPDATE... WHERE revision=expected`; `@stale`, `@conflict`, `40001`; `@SELECT FOR UPDATE`; unique constraints; `@idempotency`, `@retry`, no last-write-wins, no silent overwrite; no duplicate canonical; no no-permission hidden.
- `@append-only` audit trigger same transaction; any failure rolls back session + revision + source + review + audit. No separate truth.
- **`@R9` `@pg_trigger_depth`, `@RES8`, `@append_audit_event`, `@record_organisation_change`, `@reject_direct_audit_insert`, `@SET LOCAL ROLE bomi_app`, `@set_config(...,true)`, `PUBLIC`, `@EXECUTE`, `@TEMP`, `@RES1-8` unchanged.**

## 7. Proposed migration + separate review

`0015_onboarding_foundation.sql` + `015_onboarding_rls.sql`. **Proposed only; NOT executed on shared/live; NOT applied to hosted Supabase; NOT added to committed `run-isolation`; no `@migration` execution now.**

**Migration ordering**: `0014_r9_hardening.sql` → `0015_onboarding_foundation.sql` → `015_onboarding_rls.sql`. Requires accepted baseline + `bomi` functions + `bomi_app`. `CREATE SCHEMA IF NOT EXISTS bomi`. Additive.

**Rollback** (not authorised/executed; no DROP in artifact): reverse order `onboarding_reviews`→`onboarding_sources`→`onboarding_references`→`onboarding_revisions`→`onboarding_sessions`; drop onboarding triggers + `bomi.*onboarding*`; `REVOKE`. No canonical touched; **`audit_events` retained**; no data loss to existing objects; empty new tables on fresh apply; separate review.

**Independent review required before ANY execution**: SQL correctness; Postgres version; RLS + `FORCE` + no `PUBLIC` + `@bomi_app`; `@append-only`; transition matrix; no-self + `@workflow.approve`; **final `@permission` mapping**; **`@organisation`/`@location` canonicalization + unresolved**; **`@R9` `@pg_trigger_depth` `@RES8`, `@RES`, `@R2`, `@RES2`**; **hosted `@Supabase`/`@Supavisor`/`@PgBouncer` `@SET LOCAL ROLE bomi_app` `@set_config(...,true)` `@TEMP` `@EXECUTE` `PUBLIC` pooler cleanup `@RLS` `@R9` `@RES`**; Prisma sync; `@backup`/`@restore`/`@PITR`/`@RPO`/`@RTO`; migration ordering/rollback; no auto activation; `authority_limits.enforcement=not_enforced`. **R9 OPEN; RES-1–RES-8 OPEN; not closed/waived.**

## 8. Tests executed + exact results

Run locally; **no shared/live; no hosted; no Git**. (skipped-test reporting preserved.)

1. `node scripts/database/validate-onboarding-wp01.mjs` → **PASS** (structural; no SQL executed; no DB contacted).
2. `node --check scripts/database/onboarding-wp01-disposable-test.mjs` → syntax ok.
3. `node scripts/database/onboarding-wp01-disposable-test.mjs` → **DISPOSABLE LOCAL PASS**. Throwaway Docker `postgres:16-alpine`, fresh DB, applies accepted baseline + proposed `0015`+`015`, runs checks, drops. Observed: `ok create draft revision=1 status=draft`; `ok client injection not applied`; `ok atomic submit status=submitted revision=2`; `ok stale revision conflict`; `ok submitted revision immutable`; `ok submitted revision no-delete`; `ok no self-approval`; `ok review append-only`; `ok tenant isolation`; `ok no canonical/permission writes`; `ok append-only audit reused`. **Not hosted proof; proposed migration still needs independent review; not shared/live.**
4. `node_modules/.bin/jest tests/onboarding-wp01-structural.spec.ts --runInBand` → 1 passed.
5. `node_modules/.bin/jest --runInBand` → **25 passed, 2 skipped; 81 passed + my structural, 11 skipped** (preserve skipped reporting; `jest... 81 passed, 11 skipped, 92 total` incl. structural; 27 suites total). No regressions. (exact counts reported at run time.)
6. `corepack pnpm -r --if-present typecheck` → all pass; `prisma validate` valid.
7. `node_modules/.bin/eslint.` → clean.
8. `node_modules/.bin/prettier --write` changed JS; `git diff --check` clean. SQL/Prisma no Prettier parser (not formatted; structural checks pass).
9. `node scripts/database/run-isolation.mjs` → **tenant isolation passed; session lifecycle passed** on throwaway disposable local; **my proposed migration not included; not shared/live.**
10. `node scripts/database/run-core-api-isolation.mjs` → **2 suites, 11 tests passed.**

**NOT executed:** proposed `0015`/`015` against shared/live/hosted; no full Next/Playwright rebuild in WP01 (no app changes); no RLS test of proposed migration inside repo `run-isolation`; hosted `@R9`,`@RES`,`@R2`,`@PgBouncer`,`@Supavisor`,`@Supabase`,`@backup`,`@restore`,`@PITR`,`@RPO`,`@RTO`,`@monitoring`,`@staging`,`@production`. Local disposable ≠ hosted.

## 9. Known limitations + unresolved risks

- **Not owner-accepted; WP02/WP03/WP04 not started.** `@append-only`, no auto, no `@authority`, no `@R9`, no `@RES`.
- **Permission mapping not final** (conservative no `@onboarding.*`, reuse `@workflow.approve`/`@workflow.submit`, no `@access.manage_grants`, no `@authority_limits`).
- **Reviewer authority conservative**; tenant-scope reviewer + full `@exact-node` + no-self independent review;
- **`verified` vs `approved` vs `reviewed` transitions** conservative; no full `@cross-section` readiness;
- **`activated` distinct + no auto; not implemented**; no `@module_activation`;
- **Append-only `@append-only` submitted + review + source + reference; draft editable;** revision history + `@audit`;
- **Canonical `@organisation`/`@location`** references read-only + unresolved; no canonical creation in WP01;
- **Evidence metadata not `@R2`/`@RES2`/`@RES-2` proof; no `@RES2`,**
- **R9 OPEN** `@hospitality_reference`,`@pg_trigger_depth`,`@TEMP`,`@EXECUTE`,`PUBLIC`,`@RES8`,`@bomi_app`,`@bomi_login`,`@bomi.hospitality_record`,`@RES-8`,`@SET LOCAL ROLE bomi_app`,`@set_config(...,true)`,`@pooler`,`@PgBouncer`,`@Supavisor`,`@Supabase`; **RES-1–RES-8 OPEN** `@R2`,`@RES2`,`@backup`,`@restore`,`@PITR`,`@RPO`,`@RTO`,`@monitoring`,`@migration`,`@staging`,`@production`,`@infrastructure`; `authority_limits.enforcement=not_enforced`.
- **Proposed migration not applied; structural + disposable-local verification not hosted; independent review + separate authorisation.**
- no `@POS`,`@payment`,`@offline`,`@AI`,`@D Sams`, no `@Git`,

## 10. Confirmation

- **WP01 only; no WP02/WP03/WP04; no onboarding API/frontend; no `@migration` executed;**
- **No shared/live migration; no `@SQL` on shared/live; no hosted `@Supabase`; no infrastructure; no credential; no `@staging`; no `@production`;**
- **No `@permission` change; no `@RLS` weakening; no `PUBLIC`; no `@BYPASSRLS`;**
- **No `@D Sams`; no `@R9`,`@RES`,`@R2`,`@RES2` close/waive; no `@authority_limits`;**
- **Accepted IMPL-001–016 + records unchanged; `BOMI-IMPL-017` `BOMI-IMPL-018`;**
- **No Git staging/commit/push/branch/history. Nothing committed. ``.**
- **WP01 ACCEPTED BY PROJECT OWNER.** WP02 authorised separately; no WP03/WP04; no package acceptance; no shared/live migration; `R9 OPEN`, `RES-1-8 OPEN`, `authority_limits.enforcement=not_enforced`.

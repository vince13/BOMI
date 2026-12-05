# BOMI-IMPL-014

Status: **ACCEPTED WITH RECORDED WP01 SECURITY EXCEPTION.**

Name: Platform Runtime Authentication, Core HTTP API and R9 Security Closure.

Scope record: `docs/implementation/BOMI-IMPL-014-SCOPE.md`.

The owner authorised implementation. The package is registered as **BOMI-IMPL-014**. Three independently verifiable boundaries are **WP01** (R9 database security closure), **WP02** (runtime authentication and authorised session), and **WP03** (Core HTTP APIs and OpenAPI contracts). These are work boundaries inside BOMI-IMPL-014, not additional package IDs.

**No accepted BOMI-IMPL-001–013 implementation record was modified.** No cloud service was provisioned, no credential was issued, no secret was created, no live/shared database operation was performed, no deployment/staging/production run occurred, and no Git stage/commit/push/branch/history operation occurred. Only a disposable local PostgreSQL 16 database was used for verification. No inherited residual was closed, reclassified, waived, or downgraded. **R9 remains open pending independent verification and actual Supabase staging verification.** `authority_limits.enforcement` remains `not_enforced`.

## WP01 — R9 database security hardening — accepted partial; R9 OPEN

### Files created

- `database/migrations/0014_r9_hardening.sql`
- `database/policies/014_r9_hardening_rls.sql`

### Change

`0014_r9_hardening.sql` is additive. It recreates the trigger-only `SECURITY DEFINER` helpers recovered from the post-`0013` schema **without** `pg_trigger_depth() < 1` authorisation. It retains `SECURITY DEFINER`, `SET search_path = pg_catalog`, original owner, volatility, and existing ACL behaviour. It revokes `EXECUTE` from `PUBLIC`, `bomi_app`, and `bomi_login` where the helper is trigger-only (and from `PUBLIC`/`bomi_app` where a non-definer calling trigger already passes through another owner-bound path). It does not grant a new request-role marker. It does not set a request-role-settable trusted-owner flag.

Owner-bound calling triggers are made `SECURITY DEFINER` + `search_path=pg_catalog` where needed to preserve legitimate nested chains after `EXECUTE` revocation:

- `bomi.record_organisation_change()` calling `bomi.append_audit_event(...)`;
- `bomi.enforce_workflow_write()` calling `bomi.workflow_task_state(...)` / `bomi.effect_workflow_task_change(...)`;
- `bomi.enforce_finance_write()` calling `bomi.finance_invoice_scope(...)` / `bomi.finance_account_is_in_scope(...)`;
- `bomi.enforce_supply_write()` calling `bomi.supply_reference_scope(...)`;
- `bomi.enforce_fb_write()` calling `bomi.fb_product_scope` / `fb_menu_scope` / `fb_order_scope` / `supply_reference_scope`;
- and `bomi.enforce_workflow_write()` effective-role checks use `pg_catalog.current_setting('role', true)` rather than `CURRENT_USER`, because inside a definer function `CURRENT_USER` is the owner. The session actor is never read from request input. Equivalent role rewrites are applied to the finance, supply, and F&B calling triggers.

`014_r9_hardening_rls.sql` revokes `TEMPORARY` from `PUBLIC`, `bomi_app`, and `bomi_login`, revokes `CREATE` on `public`/`bomi` from those request roles, and grants `USAGE`. No table policy is weakened. The accepted `0013_construction_rls.sql` temp revocation is not removed.

The isolation harness (`scripts/database/tenant-isolation.mjs`) now applies `0014` + `014`, expects the hardened functions, and retains/extends R9 tests: request-role `CREATE TEMP TABLE` is blocked `42501`, temporary-trigger R9 probing is blocked, direct internal helper calls are blocked, nested legitimate trigger chains still pass, and request roles have no `TEMP`.

### Honest scope of WP01

The `pg_trigger_depth()` guard on `bomi.hospitality_reference(text,uuid)` remains **in addition to** `TEMP` revocation in this implementation because the accepted hospitality trusted-owner logic in `bomi.enforce_hospitality_write()` cannot be safely made definer without changing `CURRENT_USER` semantics for `bomi.hospitality_record`. **R9 is not described as closed.** Revoking `TEMP` + `EXECUTE` + pinned search paths + removing trigger-depth authorisation from construction/reporting/AI/workflow/finance/supply/F&B/audit helpers is additive hardening, but a complete R9 closure requires independent verification on disposable PostgreSQL 16.16 **and** actual Supabase staging with the intended roles and Supavisor/PgBouncer pooler. Those hosted checks were not run. The existing `RES-8` `bomi.hospitality_record` residual and `RES-1` session-actor residual remain open.

Verification requested on disposable PostgreSQL 16.16 and not claiming hosted proof: effective privileges (`pg_roles`, `pg_auth_members`, `pg_database.datacl`, `pg_default_acl`, `has_database_privilege(...,'TEMP')`, schema/table/column privileges), `proowner`, `prosecdef`, `proacl`, `proconfig=search_path=pg_catalog`, legitimate nested trigger chains, adversarial `CREATE TEMP`, temporary-trigger, nested-trigger, search-path-shadowing, and role-switching attempts. Supabase staging must verify `REVOKE TEMPORARY` under managed roles, `SET LOCAL ROLE bomi_app`, transaction-local `set_config(...,true)`, cleanup on commit/failure, pooler reuse, and no re-grant of `TEMP`.

## WP02 — runtime authentication and authorised session — ACCEPTED

### Files created / extended

- `apps/server/src/infrastructure/authentication/auth.guard.ts`
- `apps/server/src/infrastructure/database/database-pool.ts`
- `apps/server/src/infrastructure/database/authorised-request-runner.ts`
- `apps/server/src/api/auth.controller.ts`
- `apps/server/src/api/api-exception.ts`, `apps/server/src/api/api-exception.filter.ts`, `apps/server/src/api/zod-validation.pipe.ts`
- `apps/server/src/infrastructure/database/authorised-session.ts` extended with `listAuthorisedTenants(...)` and `ApiException` rethrow; existing `openAuthorisedSession(...)` retained.

### Authentication

`AuthGuard` requires `Authorization: Bearer <token>`, rejects missing/invalid credentials before protected database work, and uses the existing `verifySupabaseAccessToken` **HS256-only** verifier. It does not accept `alg:none`, `RS256`, `ES256`, or JWKS. Settings come from `SUPABASE_JWT_SECRET`, `SUPABASE_JWT_ISSUER`, `SUPABASE_JWT_AUDIENCE` (default `authenticated`). Missing auth config fails closed `503`. No credential is logged. No provider call is made. **ADR-004 hosted Supabase `HS256` vs `JWKS` was not re-decided; currently supported HS256 is used.** `@nestjs/jwt` was not added.

### Authorised session lifecycle

`DatabasePool` uses `DATABASE_URL_APP` else `DATABASE_URL`, requires a connection string, rejects no-DB `503`, and does not log connection strings. `AuthorisedRequestRunner` acquires a `pg` client, calls `openAuthorisedSession`, and releases healthy clients, destroying broken clients. `openAuthorisedSession` remains the protected transaction entry point:

- verifies the JWT;
- refuses superuser / `BYPASSRLS` session users;
- `BEGIN`;
- `SET LOCAL ROLE bomi_app`;
- maps `sub` to `bomi.user_account_for_subject`, never trusts client actor ids;
- `set_config('bomi.user_account_id',...,true)` and `set_config('bomi.tenant_id',...,true)`;
- reads `tenant_memberships`, applies `resolveAuthorisedTenant`, explicit `x-tenant-id` or `?tenantId` selection, active membership, disabled account, suspended membership, no-membership, wrong-tenant, and `tenant_selection_required` handling;
- protected work runs inside the same transaction;
- `COMMIT` on success, `ROLLBACK` on any failure or permission refusal;
- clears `bomi.user_account_id`, `bomi.tenant_id`, `RESET ROLE`, destroys broken connections; pooled reuse cannot keep previous actor/tenant.

`GET /api/v1/auth/session` returns `{userAccountId, tenantId}` inside an authorised session. `GET /api/v1/tenants` uses `listAuthorisedTenants`, verifies the same JWT + safe session role + subject mapping, and returns active memberships `{tenantId}` **without selecting a tenant** or reading domain tables. No tenant/actor is accepted from a client body. `authority_limits.enforcement` stays `not_enforced`.

## WP03 — Core HTTP APIs + OpenAPI — ACCEPTED

### Files created

- `apps/server/src/api/organisation.controller.ts`
- `apps/server/src/api/workforce.controller.ts`
- `apps/server/src/api/workflow.controller.ts`
- `apps/server/src/api/evidence.controller.ts`
- `apps/server/src/api/audit.controller.ts`
- `apps/server/src/modules/organisation/application/require-permission.ts`
- `packages/validation/src/core-api.ts`

`apps/server/src/bootstrap/app.module.ts` registers controllers, `DatabasePool`, `AuthorisedRequestRunner`, `AuthGuard` usage, and `ApiExceptionFilter`. `apps/server/src/main.ts` keeps `/docs`. `packages/validation` adds strict Zod request schemas. Unknown fields are rejected; `tenant_id`, `owner_user_account_id`, `actor`, `submitted_by`, `created_by`, `provisioned_by`, role/superuser flags are not accepted. `@bomi/permissions` `resolveAuthorisedTenant` is used. Application functions `recordEmployment`, `submitWorkflowTask`, `recordWorkflowDecision`, `registerEvidenceOriginal`/annotation semantics are preserved.

### Endpoints (`/api/v1`, `@ApiBearerAuth`)

**Auth:** `GET /auth/session`, `GET /tenants`. **Organisation/Grants:** `GET/POST /organisation/legal-entities`, `businesses`, `brands`, `branches`, `locations`, `module-activations`, `access-grants`, `module-access-grants`. **Workforce:** `GET/POST /workforce/departments`, `teams`, `positions`, `members`, `employments`, `assignments`; `PATCH /workforce/departments/:id`. **Workflow:** `GET/POST /workflow/tasks`, `GET /workflow/tasks/:id`, `GET/POST /workflow/tasks/:id/decisions`, `POST /workflow/tasks/:id/escalations`, `GET/POST /workflow/delegations`. **Evidence metadata:** `GET/POST /evidence/objects`, `GET /evidence/objects/:id`, `GET/POST /evidence/objects/:id/annotations`. **Audit:** `GET /audit/events`. OpenAPI JSON `/docs-json` + UI `/docs`. `/health` remains.

### Permission checks + tenant isolation

`requirePermission` checks active exact-node grants for the current session actor; no permission is implied. Organisation writes require `access.manage_grants`; `access-grants` administration uses `requireAccessManageGrants` (exact node OR tenant-root appointment for `access_permission_grants`, matching `grant_write_allowed(root_may_appoint=true)`), while `module-access-grants` requires `access.manage_grants` at the exact node; workforce read/manage uses `workforce.*`; department update requires **both** `workforce.read` + `workforce.manage_structure`; employment uses `workforce.manage_employment`; workflow uses `workflow.read` + `submit`/`approve`/`escalate`/`delegate`; evidence uses `evidence.capture` + `evidence.read` + `evidence.annotate`; audit uses `audit.read` at tenant. The database still enforces RLS, separation of duties, append-only rules, owner, and trigger checks. `openAuthorisedSession` `SET LOCAL ROLE bomi_app`; every row is filtered by `tenant_id = bomi.current_tenant_id()`. Cross-tenant ids are not authorised. `ApiExceptionFilter` maps `42501`→403, `23505`→409, `23503`/`23514`/`22P02`→400, deterministic `ApiException` statuses, no raw DB detail, hiding row existence. Unauthorised requests do not run protected SQL.

### Unconfigured external storage fails closed

No live Cloudflare R2 bucket is created or required for **Core Evidence metadata + annotation + audit** acceptance. `POST /evidence/objects` registers metadata only; it returns **no presigned upload URL** and calls no R2 endpoint. `storageProvider`/`bucket` are recorded metadata; object-key tenant prefix and `evidence.capture` are still checked. Existing `readR2Configuration` / `createR2ObjectStorageFromEnv` remains fail-closed `{ok:false,reason:'not_configured'}`; no secret is read from request data and no public bucket is invented. **Live R2 lifecycle, presigned PUT/GET, byte/checksum round-trip, retention, orphan cleanup remain deferred `PLAT-R2-LIFECYCLE`.** No live R2 test was run.

## Deferred capabilities remain deferred

Live R2 bucket provisioning + lifecycle; `pgmq` workers; full PWA/apps-web; offline sync; Business-Control/Industry HTTP controllers (F&B, Hospitality, Construction HTTP, Finance, Procurement, Inventory, Assets, Reporting, AI); Construction C4–C12; Hospitality H2–H10; AI runtime; monitoring/alerting; backup/PITR; multi-client staging; `D Sams` deployment; production; `authority_limits` activation. `docs/implementation/deferred-scope-register.md` is preserved; only `BOMI-IMPL-014` `PLAT-AUTH-CORE-API` / `R9` entries were reconciled. No deferred feature was reopened.

## Unresolved external verification / genuine blockers

1. **R9 not closed.** `bomi.hospitality_reference` retains `pg_trigger_depth` + `TEMP` revocation. Full removal requires hospitality trusted-owner redesign or platform boundary decision, independent review, and actual Supabase staging. Not blocking local Core API, but blocking R9 closure / cloud exposure.
2. **Supabase staging not run.** `SET LOCAL ROLE`, `TEMP` revocation, `EXECUTE`, `search_path`, pooler cleanup, `bomi_login`/`bomi_app` deployed passwords, HS256 issuer/audience, disabled accounts/memberships, and tenant isolation on actual Supabase/Supavisor require staging. Not run.
3. **`bomi_login` LOGIN + password not provisioned.** No credentials issued; production connection uses `DATABASE_URL_APP` when later authorised. `RES-1` remains.
4. **No live R2.** Core metadata accepted; byte lifecycle deferred.
5. No genuine local implementation blocker remains. No owner acceptance is claimed.

## Verification executed on 5 December 2026

Commands run in `/Users/newgen/Desktop/BOMI`. `pnpm` itself was not on `PATH`; `corepack pnpm` was used, with `node_modules/.bin` equivalents. The recursive wrapper `corepack pnpm typecheck` is not used because its package script invokes `pnpm`; `corepack pnpm -r --if-present typecheck` was used. No command modified Git state.

| Command                                                                                                                  | Exit | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------ | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cd database && DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:5432/postgres' node_modules/.bin/prisma validate` | 0    | `The schema at prisma/schema.prisma is valid`. Prisma schema untouched.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `corepack pnpm -r --if-present typecheck`                                                                                | 0    | `Scope: 8 of 9 workspace projects`; `apps/server`, `apps/web`, `@bomi/contracts`, `@bomi/permissions`, `@bomi/validation`, `@bomi/database` passed. `corepack pnpm typecheck` was attempted and failed `pnpm: command not found`; this does not count as a check.                                                                                                                                                                                                                                    |
| `node_modules/.bin/eslint .`                                                                                             | 0    | no findings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `node_modules/.bin/jest --runInBand`                                                                                     | 0    | **23 suites passed + 1 skipped; 77 tests passed; 9 skipped; 86 total; 0 snapshots.** The skipped suite is `core-api-http-database.spec.ts` in plain Jest without `DATABASE_URL_APP`; the same real-PG suite is separately run by `node scripts/database/run-core-api-isolation.mjs`. Includes `core-api.spec.ts`, `require-permission.spec.ts`, existing `authorised-session.spec.ts`, `verify-supabase-jwt.spec.ts`, `r2-object-storage.spec.ts`, tenant/permission/construction/hospitality tests. |
| `node scripts/database/run-core-api-isolation.mjs`                                                                       | 0    | Real NestJS HTTP against disposable PostgreSQL 16.16; **1 suite / 9 tests passed**; no mocked service.                                                                                                                                                                                                                                                                                                                                                                                               |
| `node scripts/database/run-isolation.mjs`                                                                                | 0    | Fresh disposable PostgreSQL **16.16**; all `0001`–`0014`, policies `001`–`014`, subject functions, request-login role; **118 `passed:` + 186 `blocked:`**; `session lifecycle: passed`; `tenant isolation: passed`. No live/shared DB.                                                                                                                                                                                                                                                               |
| `node_modules/.bin/prettier --check` on changed TS/JS/JSON/MD/YAML files                                                 | 0    | changed files formatted. SQL has no configured SQL formatter.                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `git diff --check`                                                                                                       | 0    | no whitespace errors.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `node --check scripts/database/tenant-isolation.mjs scripts/database/session-lifecycle.mjs`                              | 0    | syntax checked.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

### WP-specific results

- **WP01:** fresh disposable `0001`–`0014` chain; `0014` + `014` applied; request-role `TEMP` false; no `CREATE` on `public`/`bomi`; `PUBLIC` not executable; trigger-only `EXECUTE` revocations; `search_path=pg_catalog`; no `bomi_app`/`bomi_login` owner; nested legitimate chains; R9 negative probes. `pg_trigger_depth` remains only on `bomi.hospitality_reference`; **R9 open**. `npm run` not used.
- **WP02:** `authorised-session.spec.ts` + `verify-supabase-jwt.spec.ts` + `core-api.spec.ts`; real disposable-PG `scripts/database/session-lifecycle.mjs` via `tenant-isolation.mjs`. Invalid/missing/wrong-issuer/wrong-audience/wrong-aud/expired/not-yet-valid/`none`/wrong-secret token rejected; no protected SQL before auth; `identity_not_configured`; superuser refused; `bomi_login` cannot call subject mapper before `SET ROLE`; `SET LOCAL ROLE bomi_app`; transaction-local actor+tenant; disabled/suspended/no membership/unknown subject; explicit tenant; wrong tenant; `tenant_selection_required`; rollback; clearing; pooled reuse; concurrent separation; no previous actor/tenant. `listAuthorisedTenants` tested in unit form; **`GET /api/v1/tenants` HTTP+PG was not separately rerun in this check.** HS256 tested; **JWKS not tested.**
- **WP03:** `core-api.spec.ts` + `require-permission.spec.ts`; no-token/no-invalid token `401`; unknown-field `400`; `/docs-json` + `/docs`; no protected SQL on unauthorised request. `ApiExceptionFilter` unit-mapped. **A full NestJS HTTP-over-real-PG integration matrix was not run as a separate suite; DB permission/tenant isolation is proven by `scripts/database/tenant-isolation.mjs`, and session lifecycle by `session-lifecycle.mjs`.** No live R2. No Business-Control/Industry routes.
- **Unconfigured external storage:** existing `readR2Configuration`/`createR2ObjectStorageFromEnv` `not_configured` tests; Core Evidence metadata returns no presigned URL and no R2 call. No live R2 test.

### Not run / external verification

No Supabase staging, Supavisor/PgBouncer hosted pooler, Supabase managed-role, or hosted `TEMP`/`EXECUTE` verification; no `bomi_login` LOGIN/password provisioning; no live/shared DB migration; no live R2; no presigned PUT/GET round trip; no `pnpm test:e2e`; no production build artifact validation; no deployment; no cloud credential. Local results do not prove hosted Supabase behaviour. No inherited residual closure. No `authority_limits` activation.

`corepack pnpm typecheck` failed once because `pnpm` is not on `PATH`; it is not counted as passed. `corepack pnpm format:check` over the whole repository was not used as a gate because pre-existing unrelated formatting failures exist; changed-file Prettier was run. `corepack pnpm test:e2e` not run.

## Owner acceptance (recorded; no R9 closure)

The owner **ACCEPTS BOMI-IMPL-014 WITH RECORDED WP01 SECURITY EXCEPTION**. **WP01** is accepted as completed partial delivery; **WP02** and **WP03** are **ACCEPTED**. Overall status is **ACCEPTED WITH RECORDED WP01 SECURITY EXCEPTION**. Acceptance does **not** close R9.

### Remaining `hospitality_reference(text,uuid)` security exception (R9)

- **Affected function:** `bomi.hospitality_reference(text, uuid)`. **Relevant migration:** `database/migrations/0012_hospitality.sql`, extended/re-applied additively by `database/migrations/0014_r9_hardening.sql`; hardening policy `database/policies/014_r9_hardening_rls.sql`.
- **Existing `pg_trigger_depth()` guard:** the function retains `IF pg_catalog.pg_trigger_depth() < 1 THEN RAISE ...`.
- **TEMP dependency:** `014_r9_hardening_rls.sql` revokes `TEMPORARY` from `PUBLIC`, `bomi_app`, `bomi_login`, and `013_construction_rls.sql` does likewise. `hospitality_reference` `EXECUTE` remains for `bomi_app`; `PUBLIC` has no execute. R9 still depends on the platform `TEMP` + trigger boundary.
- **Why not removed here:** safely removing `pg_trigger_depth()` requires a separate hospitality trusted-owner design. `bomi.enforce_hospitality_write()` uses `CURRENT_USER` + `bomi.hospitality_record` (`RES-8`) to distinguish direct `bomi_app` writes from `SECURITY DEFINER` hospitality helpers. Making it `SECURITY DEFINER` would change `CURRENT_USER` semantics and can reintroduce trusted-owner bypass; simply revoking `EXECUTE` breaks legitimate `hospitality_reference` calls. No hospitality redesign was attempted.
- **Local vs hosted evidence:** disposable PostgreSQL 16.16 tests prove local nested-trigger, direct-helper, `TEMP`, `EXECUTE`, ownership, `search_path`, and cleanup behaviour. They do **not** establish hosted Supabase security.
- **Verification still required before R9 can close:** independent review + hosted verification on actual Supabase staging with intended managed roles, no `TEMP`/re-grant, no `EXECUTE` on internals, `SET LOCAL ROLE bomi_app`, transaction-local `set_config(...,true)`, cleanup on commit/failure, pooler (Supavisor/PgBouncer) reuse, and adversarial temp/nested/search-path/role tests. **R9 remains OPEN, not closed or waived.**
- This exception does not block WP02, WP03, or later authorised implementation.

### Residuals retained

All eight inherited residuals (`RES-1`–`RES-8`) remain open. `authority_limits.enforcement='not_enforced'`. No inherited residual is closed, waived, downgraded, or reclassified.

# BOMI-IMPL-013

Status: **ACCEPTED BY PROJECT OWNER (Release 1, P10 C1–C3 only).**

Acceptance date: **4 December 2026**. The owner confirmed the Release 1 scope (P10 C1–C3) on 3 December 2026, reviewed the implementation, independent source-level review, 4 December 2026 R9 and construction-integrity remediations, effective-privilege inspection, documentation reconciliation, and disposable PostgreSQL 16.16 migration and isolation results, and approved acceptance of **BOMI-IMPL-013 strictly within P10 C1–C3**. Acceptance covers the uncommitted working tree on `main` at `HEAD` `d9ff3cca18b64da927fc34acd47e81522404fccb`. P10 stages **C4–C12 remain deferred**, and `authority_limits.enforcement` remains `not_enforced`. Acceptance does not authorise any commit, push, deploy, release, production build, browser/E2E verification, or live or shared-database migration (none of which was performed). All **eight inherited residuals remain open and unchanged**. Residual **R9** has been reproduced, remediated in Construction, and mitigated at the database `TEMP` privilege boundary, and remains recorded as a **bounded open platform residual**; the database owner must apply the `TEMP` revocation and subsequent provisioning or privilege changes must not re-grant `TEMP` to `PUBLIC`, `bomi_app`, or `bomi_login`.

Name: Construction module, Release 1 — project and site control.

Scope record: `docs/implementation/BOMI-IMPL-013-SCOPE.md`.

## Implementation record

The migration is `database/migrations/0013_construction.sql`. Policies are `database/policies/013_construction_rls.sql`. The Prisma mirror is `database/prisma/schema.prisma`; its header names `0013_construction.sql`.

Release 1 records a proposed project, its authorisation, linear controlled scope versions, sites, WBS nodes, work packages, activities, finish-to-start dependencies, linear approved schedule baselines and entries, reported progress, one authoritative verification per progress report, and delay events. It does not record cost, procurement, stock, contracts, quality, HSE, handover, or external integration. It adds no screen, page, route, controller, or provider.

The migration creates fourteen tables:

- `construction_projects`
- `construction_project_authorisations`
- `construction_scope_versions`
- `construction_sites`
- `construction_wbs_nodes`
- `construction_work_packages`
- `construction_activities`
- `construction_activity_dependencies`
- `construction_schedule_baselines`
- `construction_schedule_entries`
- `construction_progress_reports`
- `construction_progress_verifications`
- `construction_delays`
- `construction_permission_grants`

It adds eight permissions: `construction.read`, `construction.manage_projects`, `construction.manage_sites`, `construction.manage_scope`, `construction.manage_schedule`, `construction.record_progress`, `construction.verify_progress`, and `construction.record_delay`. The earlier IMPL-003 placeholder `construction.manage_site_records` remains in the catalogue; the construction grant table refuses it, so it grants no Release 1 operation.

A project exists as proposed. A separate append-only authorisation row cites one unique approved workflow task and decision at the same node (`UNIQUE (tenant_id, project_id)` and `UNIQUE (tenant_id, workflow_decision_id)`). The decision owner is not the project owner. A scope or baseline revision is a new row forming a linear chain (`UNIQUE (tenant_id, supersedes_id)` and advancing `version_number`); the earlier row remains and cannot be updated or deleted. Each schedule baseline cites one unique approved workflow decision (`UNIQUE (tenant_id, authorised_decision_id)`) at the same node whose decider is neither the project owner nor the baseline creator and is not already used for project authorisation. A WBS parent must be in the same project and node. Cross-row references for construction tables are validated in the `SECURITY DEFINER` trigger `bomi.enforce_construction_references()`. A progress report keeps the activity's declared progress method. A progress verification is a single immutable authoritative record per progress report (`UNIQUE (tenant_id, report_id)`) by a different actor and does not change the report. A delay records cause, duration, and schedule impact without making a contractual or legal determination.

The write trigger `bomi.enforce_construction_write()` (`SECURITY INVOKER`) refuses UPDATE and DELETE for every role, sets the tenant and owner from the session, requires active tenant membership, valid organisational scope, active construction module at the exact node, and the table's construction permission, and refuses any effective role other than `bomi_app`. It uses no request-role-settable marker. `bomi.enforce_construction_references()` and the table-specific validation triggers run as `SECURITY DEFINER` (`SET search_path = pg_catalog`), and neither `bomi_app`, `bomi_login`, nor `PUBLIC` holds `EXECUTE` on them or on `bomi.construction_reference(...)` and `bomi.construction_decision(...)`. `bomi.record_construction_progress` and `bomi.verify_construction_progress` are `SECURITY INVOKER`, so a caller needs `construction.read` and the relevant write permission and takes the same database checks. `database/policies/013_construction_rls.sql` also revokes database `TEMP` privileges from `PUBLIC`, `bomi_app`, and `bomi_login`.

`bomi.reporting_require_source(...)` and `bomi.ai_require_source(...)` are replaced with versions that add construction branches for a project, site, work package, activity, progress report, progress verification, and delay. Every pre-existing finance, procurement, inventory, asset, workforce, workflow, evidence, audit, reporting, food-and-beverage, and hospitality branch is preserved. A citation resolves the row's node and requires `construction.read`; it changes no construction row. `bomi.enforce_grant_administration(...)` is replaced only to include `construction_permission_grants` in the existing grant-table list.

The server surface has two functions under `apps/server/src/modules/construction/application/`: `recordConstructionProgress` and `verifyConstructionProgress`. Each sends no actor id, calls the database function, and translates refusals into typed reasons (`construction_progress_method_mismatch`, `construction_verification_is_self`, `construction_progress_already_verified`, `construction_access_not_granted`). There is no HTTP route.

The isolation harness adds `0013_construction.sql` and `013_construction_rls.sql` to its file lists, all fourteen tables to the expected table set, the fifteen construction functions (`enforce_construction_references` plus the fourteen earlier functions) to the definer and invoker sets, and construction cases for scope rules, R9 protections, immutability, tenancy, permissions, project authorisation decision reuse, baseline approval integrity, linear version chains, one-verification-per-report integrity, reporting, and AI citations.

## Independent review findings and remediations (4 December 2026)

### Confirmed defects corrected

**F-01 — the construction grant UPDATE policy was broader than its trigger and the established exact-node rule.**

- **Root cause:** `database/policies/013_construction_rls.sql` originally used `bomi.grant_write_allowed(..., true)` for both `USING` and `WITH CHECK` of `construction_permission_grants_update`, while `bomi.enforce_grant_administration()` and `006_grant_administration_rls.sql` use `false` for module grant tables.
- **Correction:** Changed both clauses to `false` in `database/policies/013_construction_rls.sql`.
- **Regression test:** `scripts/database/tenant-isolation.mjs` designates a tenant-root-only administrator and verifies zero rows affected and unchanged grant status on attempted business-node revocation, alongside exact-node revocation, widening refusal, revoked-grant reactivation refusal, and self-revocation refusal.

**R9 — temporary-trigger reachability of `SECURITY DEFINER` functions via `pg_trigger_depth()` and unnecessary `bomi_app` `EXECUTE` grants.**

- **Root cause:** Prior to remediation, `PUBLIC` held default `TEMP` privilege on newly created databases (`pg_database.datacl IS NULL`, `has_database_privilege('bomi_app', ..., 'TEMP') = true`), allowing `bomi_app` to create temporary tables and `pg_temp` triggers that satisfied `pg_trigger_depth() < 1`. In addition, `0013_construction.sql` granted `EXECUTE` to `bomi_app` on `bomi.construction_reference(text, uuid)`, `bomi.construction_decision(uuid)`, and all seven `SECURITY DEFINER` construction validation triggers because `bomi.enforce_construction_write()` (`SECURITY INVOKER`) called `bomi.construction_reference(...)`.
- **Pre-fix reproduction (disposable PostgreSQL 16.16 database):** With `visible_projects = 0` under RLS for an actor lacking `construction.read`, inserting a hidden project UUID into `pg_temp.r9_src` with a `BEFORE INSERT` trigger calling `bomi.construction_reference('project', NEW.target_id)` disclosed `{scope_type: "business", scope_id, project_id, owner_id}`.
- **Correction:**
  1. Moved all `bomi.construction_reference(...)` checks out of `bomi.enforce_construction_write()` (`SECURITY INVOKER`) into a dedicated `SECURITY DEFINER` trigger `bomi.enforce_construction_references()` (`SET search_path = pg_catalog`) attached `BEFORE INSERT` on all thirteen operational construction tables (`*_references`).
  2. Revoked `EXECUTE` from `PUBLIC` and `bomi_app` on `bomi.construction_reference(text, uuid)`, `bomi.construction_decision(uuid)`, `bomi.enforce_construction_references()`, and all seven `SECURITY DEFINER` construction validation trigger functions (`0013_construction.sql`).
  3. Revoked database `TEMP` privilege from `PUBLIC`, `bomi_app`, and `bomi_login` (when present) in `database/policies/013_construction_rls.sql`.
- **Post-fix verification & remaining exposure:**
  - `bomi_app`, `bomi_login`, and `public` all have `has_database_privilege(..., 'TEMP') = false` (`pg_database.datacl = {=c/postgres,postgres=CTc/postgres}`) and no `CREATE` on `public` or `bomi`.
  - Under `bomi_app`, `CREATE TEMP TABLE r9_probe (target_id uuid)` fails with `42501` (`permission denied to create temporary tables`), and direct calls to `bomi.construction_reference` and `bomi.construction_decision` fail with `42501` (`permission denied for function ...`).
  - **Remaining platform caveat (why R9 is retained as a bounded open residual):** `bomi.reporting_require_source(...)` and `bomi.ai_require_source(...)` (plus inherited `0003`–`0012` helpers such as `hospitality_reference`, `workflow_task_state`, `effect_workflow_task_change`, and `append_audit_event`) still rely on `pg_trigger_depth() < 1` because their callers in `0010`/`0011` and earlier accepted migrations are `SECURITY INVOKER` and retain `EXECUTE` for `bomi_app`. In any database provisioned with `013_construction_rls.sql` by the database owner, `TEMP` revocation blocks temporary-trigger creation across all modules; however, if an external deployment applies migrations without database-owner privilege or re-grants `TEMP` on the database, those non-construction `pg_trigger_depth()` functions would again be reachable via `pg_temp`. Construction's own internal resolvers (`construction_reference`, `construction_decision`, and construction definer triggers) are closed independently of `TEMP`.

**F-06 — progress verification multiplicity allowed conflicting outcomes on one report.**

- **Root cause:** `construction_progress_verifications` lacked a uniqueness constraint on `(tenant_id, report_id)`, permitting repeated or contradictory (`accepted` and `rejected`) verifications on the same progress report.
- **Correction:** Added `UNIQUE (tenant_id, report_id)` on `construction_progress_verifications` in `0013_construction.sql` (and `@@unique([tenantId, reportId])` in `schema.prisma`), establishing **one authoritative verification per progress report** for Release 1. Added `construction_progress_already_verified` (`23505`) mapping in `verifyConstructionProgress` and unit test coverage in `verify-construction-progress.spec.ts`. A rejected report remains immutable; subsequent work submits a new progress report row.
- **Regression test:** `tenant-isolation.mjs` verifies repeated verification by the same verifier (`verify_construction_progress` and direct `INSERT`) fails with `23505`, and conflicting `'rejected'` verification by a third distinct actor fails with `23505`.

**F-07 — schedule baseline approval lacked decision uniqueness and owner separation.**

- **Root cause:** `construction_schedule_baselines` had no `UNIQUE (tenant_id, authorised_decision_id)` constraint, and `bomi.enforce_construction_baseline()` did not verify `task.scope_type/id`, decision-owner separation from the project owner and baseline creator, or cross-table decision reuse against `construction_project_authorisations`.
- **Correction:** Added `UNIQUE (tenant_id, authorised_decision_id)` on `construction_schedule_baselines` (`0013_construction.sql` and `schema.prisma`). Strengthened `bomi.enforce_construction_baseline()` to check project existence/node, `task.scope_type/id` node match, `decision_owner <> project_owner` (`42501`), `decision_owner <> NEW.owner_user_account_id` (`42501`), and non-reuse of decisions already recorded in `construction_project_authorisations` (`23514`), and updated `bomi.enforce_construction_project_authorisation()` symmetrically against `construction_schedule_baselines`.
- **Regression test:** `tenant-isolation.mjs` uses distinct approved decisions for valid baselines and asserts refusals for project-owner self-approval (`42501`), reusing a project-authorisation decision (`23514`), cross-node baseline approval decision (`23514`), and reusing one baseline decision across projects (`23505`).

**F-08 — scope versions and schedule baselines allowed branching `supersedes_id` chains.**

- **Root cause:** Both `construction_scope_versions` and `construction_schedule_baselines` enforced unique `(tenant_id, project_id, version_number)` and unique original (`WHERE supersedes_id IS NULL`), but lacked `UNIQUE (tenant_id, supersedes_id)`, allowing multiple revisions to supersede the same prior version and creating ambiguity in determining the latest authoritative version.
- **Correction:** Added `UNIQUE (tenant_id, supersedes_id)` to both `construction_scope_versions` and `construction_schedule_baselines` (`0013_construction.sql` and `schema.prisma`), enforcing a **strict linear revision chain** (`v1 ← v2 ← v3`) per project. Also strengthened `bomi.enforce_construction_scope_version()`, `bomi.enforce_construction_baseline()`, and `bomi.enforce_construction_references()` to check `scope_type` and `scope_id` consistency on `supersedes_id`.
- **Regression test:** `tenant-isolation.mjs` tests duplicate originals (`23505`), original `version_number <> 1` (`23514`), non-advancing revision versions (`23514`), branching revisions (`23505`), cross-project `supersedes_id` (`23514`), unknown `supersedes_id` (`23514`), cross-node `supersedes_id` (`23514`), and cross-tenant `supersedes_id` (`23514`) on both scope versions and schedule baselines.

### Test gaps and documentation reconciliations corrected

- **F-02:** Added reachable two-activity dependency cycle (`A → B`, then `B → A` -> `23514`, `a dependency cycle is refused`).
- **F-03:** Updated direct resolver refusal checks (`bomi.construction_reference` and `bomi.construction_decision` -> `42501`, `permission denied for function ...`) and added `CREATE TEMP TABLE` refusal (`42501`).
- **F-04:** Added construction grant narrowing/revocation/reactivation/self-revocation/tenant-root-only tests.
- **Project authorisation decision reuse test:** Added distinct tests exercising `UNIQUE (tenant_id, project_id)` (second authorisation for same project using a separate valid decision) and `UNIQUE (tenant_id, workflow_decision_id)` (reusing the first project's `workflow_decision_id` on `secondProjectId`), verifying each constraint separately.
- **Documentation reconciliation:** Updated `CHANGELOG.md` (adding 4 December 2026 entry reconciling R9 and verification counts), `docs/product/README.md`, `docs/architecture/system-context.md`, `docs/implementation/implementation-register.md`, `docs/implementation/approval-register.md`, and this record.

### Findings assessed as no defect

- **Progress quantity and percentage semantics:** The scope requires both values to be recorded with the method, not derived arithmetically. Range checks (`reported_percentage` `0..100`, `reported_quantity >= 0`) and method matching against the activity's `progress_method` remain enforced.
- **WBS multi-node cycle reachability:** Append-only inserts require `parent_id` to already exist (non-deferrable FK) and updates are refused, so a multi-node WBS cycle is unreachable; self-parenting and cross-project parentage are refused and tested, and the recursive ancestor check remains as defence in depth.

## Effective privilege findings (disposable PostgreSQL 16.16 catalog inspection)

Inspected directly against the fully migrated disposable database (`bomi_probe` after `0001`–`0013`, `001`–`013`, `001`–`002` functions, and `002_bomi_login.sql`):

- **`pg_default_acl`:** `[]` (no default privilege entries exist).
- **`pg_roles` & `pg_auth_members`:**
  - `bomi_app`: `rolsuper=false`, `rolinherit=false`, `rolcreaterole=false`, `rolcreatedb=false`, `rolcanlogin=false`, `rolbypassrls=false`; zero role memberships (`app_membership_count = 0`).
  - `bomi_login`: `rolsuper=false`, `rolinherit=false`, `rolcreaterole=false`, `rolcreatedb=false`, `rolcanlogin=false`, `rolbypassrls=false`; sole role membership is `bomi_app` with `inherit_option=false`.
  - `postgres` (migration/owner role): superuser/owner.
- **Database & schema privileges:**
  - `pg_database.datacl = {=c/postgres,postgres=CTc/postgres}`.
  - `has_database_privilege('bomi_app', current_database(), 'TEMP') = false`; `has_database_privilege('bomi_login', ..., 'TEMP') = false`; `has_database_privilege('public', ..., 'TEMP') = false`.
  - `has_schema_privilege('bomi_app', 'public', 'CREATE') = false`; `has_schema_privilege('bomi_app', 'bomi', 'CREATE') = false`.
- **`information_schema.table_privileges` (on all 14 `construction_*` tables):**
  - `bomi_app`: `INSERT,SELECT` on the 13 operational tables; `INSERT,SELECT,UPDATE` on `construction_permission_grants`; `DELETE` on none.
  - `PUBLIC` and `bomi_login`: zero table grants.
- **`information_schema.column_privileges` & `pg_attribute.attacl`:**
  - Zero column-specific ACLs (`pg_attribute.attacl IS NOT NULL` returns `[]` across all 14 `construction_*` tables). `information_schema.column_privileges` reflects only the uniform table-level `SELECT`/`INSERT` (plus `UPDATE` on `construction_permission_grants`) privileges inherited from the table ACLs; no column-level bypass exists.
- **`pg_proc` & `information_schema.routine_privileges`:**
  - Every `bomi.*` construction and shared function is owned by `postgres`, has `proconfig = ["search_path=pg_catalog"]`, and grants zero `EXECUTE` to `PUBLIC` or `bomi_login`.
  - `SECURITY INVOKER` (`prosecdef=false`) granted to `bomi_app`: `current_actor_holds_construction_permission`, `enforce_construction_write`, `reject_invalid_construction_permission`, `record_construction_progress`, `verify_construction_progress`, `enforce_grant_administration`.
  - `SECURITY DEFINER` (`prosecdef=true`) **revoked from `PUBLIC` and `bomi_app`** (executable by `postgres` only): `construction_reference`, `construction_decision`, `enforce_construction_references`, `enforce_construction_project_authorisation`, `enforce_construction_wbs_node`, `enforce_construction_dependency`, `enforce_construction_scope_version`, `enforce_construction_baseline`, `enforce_construction_schedule_entry`, `enforce_construction_progress_verification`.
  - `SECURITY DEFINER` (`prosecdef=true`) shared source checks granted to `bomi_app` (for `enforce_reporting_write` / `enforce_ai_write`): `reporting_require_source`, `ai_require_source`.
- **RLS:** All 14 construction tables have `relrowsecurity = true` and `relforcerowsecurity = true`, no `DELETE` policy, `SELECT` requiring active membership + session tenant + `construction.read` at the node, `INSERT` requiring the table's write permission at the node, and `construction_permission_grants_update` using `bomi.grant_write_allowed(..., false)`. `authority_limits.enforcement` remains `not_enforced`.

## Fresh migration chain and shared-function regressions

The isolation runner (`node scripts/database/run-isolation.mjs`) reconstructs a fresh disposable PostgreSQL 16.16 database and applies `0001`–`0013`, policies `001`–`013`, functions `001`–`002`, and role `002_bomi_login.sql` in order, then executes the full existing module suite (finance, procurement, inventory, asset, workforce, workflow, evidence, audit, reporting, food-and-beverage, hospitality, and construction) plus `session-lifecycle.mjs`.

Direct comparison of `bomi.reporting_require_source(...)`, `bomi.ai_require_source(...)`, and `bomi.enforce_grant_administration()` in `0013_construction.sql` against `0010_reporting_assurance.sql`, `0011_ai_intelligence.sql`, and `0006_grant_administration.sql` (including IMPL-012 hospitality edits) confirms that only `construction_permission_grants` and the 7 construction citation branches + `construction.read` checks were added and the two prior `'construction'` refusal guards removed; every pre-existing module branch is preserved verbatim.

## Corrections and changed files

| File                                                                                                                                                                                                                  | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `database/migrations/0013_construction.sql`                                                                                                                                                                           | Added linear `UNIQUE (tenant_id, supersedes_id)` on scope/baseline tables, `UNIQUE (tenant_id, authorised_decision_id)` on baselines, `UNIQUE (tenant_id, report_id)` on verifications, `bomi.enforce_construction_references()` (`SECURITY DEFINER`), owner/reuse hardening in `enforce_construction_baseline()` and `enforce_construction_project_authorisation()`, and revoked `EXECUTE` on construction definer functions from `PUBLIC` and `bomi_app`. |
| `database/policies/013_construction_rls.sql`                                                                                                                                                                          | Fixed `construction_permission_grants_update` to `grant_write_allowed(..., false)` in `USING` and `WITH CHECK`; revoked database `TEMP` privilege from `PUBLIC`, `bomi_app`, and `bomi_login` (when present).                                                                                                                                                                                                                                               |
| `database/prisma/schema.prisma`                                                                                                                                                                                       | Mirrored `@@unique([tenantId, supersedesId])` on scope versions and baselines, `@@unique([tenantId, authorisedDecisionId])` on baselines, and `@@unique([tenantId, reportId])` on progress verifications.                                                                                                                                                                                                                                                   |
| `apps/server/src/modules/construction/application/verify-construction-progress.ts`                                                                                                                                    | Mapped SQLSTATE `23505` to typed failure reason `construction_progress_already_verified`.                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/server/src/modules/construction/application/verify-construction-progress.spec.ts`                                                                                                                               | Added unit test for `construction_progress_already_verified` on `23505`.                                                                                                                                                                                                                                                                                                                                                                                    |
| `scripts/database/tenant-isolation.mjs`                                                                                                                                                                               | Added `enforce_construction_references` check, `TEMP` and definer-`EXECUTE` boundary assertions, R9 refusal tests, project-auth decision-reuse vs project-id uniqueness tests, baseline approval/owner/reuse tests, scope & baseline linear revision/cross-project/cross-node/cross-tenant tests, and repeated/conflicting verification tests.                                                                                                              |
| `CHANGELOG.md`, `docs/product/README.md`, `docs/architecture/system-context.md`, `docs/implementation/implementation-register.md`, `docs/implementation/approval-register.md`, `docs/implementation/BOMI-IMPL-013.md` | Reconciled IMPL-013 implementation status, C1–C3 scope, C4–C12 deferral, eight inherited residuals, R9 remediation/caveat, and latest verification results.                                                                                                                                                                                                                                                                                                 |

## Verification

Run locally on 4 December 2026 after all code, schema, policy, test, and documentation edits. `pnpm` is not on the host `PATH`, so the repository's workspace binaries and isolation runner were invoked directly.

| Command                                                                                                                      | Result                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `cd database && DATABASE_URL='postgresql://bomi:bomi@127.0.0.1:5432/bomi' node_modules/.bin/prisma validate`                 | exit 0; `The schema at prisma/schema.prisma is valid`                                                                        |
| `node_modules/.bin/tsc -p apps/server/tsconfig.json --noEmit`                                                                | exit 0                                                                                                                       |
| `node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit`                                                                   | exit 0                                                                                                                       |
| `node_modules/.bin/tsc -p packages/contracts/tsconfig.json --noEmit`                                                         | exit 0                                                                                                                       |
| `node_modules/.bin/tsc -p packages/permissions/tsconfig.json --noEmit`                                                       | exit 0                                                                                                                       |
| `node_modules/.bin/tsc -p packages/validation/tsconfig.json --noEmit`                                                        | exit 0                                                                                                                       |
| `node_modules/.bin/eslint .`                                                                                                 | exit 0                                                                                                                       |
| `node_modules/.bin/jest --runInBand`                                                                                         | exit 0; 21 suites, 71 tests, none skipped                                                                                    |
| `node_modules/.bin/jest --runInBand apps/server/src/modules/construction`                                                    | exit 0; 2 suites, 5 tests                                                                                                    |
| `node scripts/database/run-isolation.mjs`                                                                                    | exit 0; PostgreSQL 16.16; 118 `passed:` lines; 186 `blocked:` lines; `session lifecycle: passed`; `tenant isolation: passed` |
| `node --check scripts/database/tenant-isolation.mjs`                                                                         | exit 0                                                                                                                       |
| `node_modules/.bin/prettier --check` on changed JS/TS and IMPL-013/product/architecture markdown files + `git diff --check`  | exit 0                                                                                                                       |
| `node_modules/.bin/prettier --check docs/implementation/implementation-register.md docs/implementation/approval-register.md` | exit 1 (pre-existing table formatting at `HEAD`, left unformatted to avoid unrelated churn)                                  |

## Boundaries that remain

All eight inherited residuals remain open and unchanged:

1. IMPL-002 session-actor exception.
2. IMPL-006 evidence migration-role insert residual.
3. IMPL-007 database-owner posting-flag residual.
4. IMPL-008 stock-flag residual.
5. IMPL-009 movement-cause residual.
6. IMPL-010 reporting-flag residual.
7. IMPL-011 `bomi.ai_record` residual.
8. IMPL-012 `bomi.hospitality_record` trusted-owner residual.

R9 remains recorded as a **bounded open platform residual**: Construction's own internal `SECURITY DEFINER` resolvers and validation triggers are no longer executable by `bomi_app`, `bomi_login`, or `PUBLIC`, and database `TEMP` privileges are revoked by `013_construction_rls.sql`. The remaining exposure is limited to deployments where `REVOKE TEMPORARY ON DATABASE` cannot run (non-owner migration role) or `TEMP` is later re-granted on the database, in which case `bomi.reporting_require_source`, `bomi.ai_require_source`, and inherited `0003`–`0012` `pg_trigger_depth()` helpers remain gated by `pg_trigger_depth() < 1`.

`authority_limits.enforcement` remains `not_enforced`. No commit, push, deploy, release, live SQL, or shared-database migration was made.

## Checks not run

- `pnpm` wrapper scripts (`pnpm db:validate`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:isolation`, `pnpm format:check`) were not run because `pnpm` is not installed on the host `PATH`; equivalent binaries ran directly.
- No production build, browser test, e2e test, deployment, live database migration, or shared-database migration was run.

## Next canonical items and owner gates

With BOMI-IMPL-001 through BOMI-IMPL-013 (Release 1, P10 C1–C3) now accepted in `docs/implementation/implementation-register.md`:

1. **Deferred P10 Construction continuation (next feature slice candidate: `P10 C4` — BOQ, estimation, rate analysis, project budgets and budget revisions; `C4–C12` remain deferred):** No `BOMI-IMPL-014` package identifier is assigned or authorised in the register; opening C4 requires an owner scope confirmation and coding authorisation (reusing IMPL-007 finance and IMPL-013 C1–C3).
2. **Existing non-package gates in `implementation-register.md` / `approval-register.md`:** The **D Sams Oven & Table** Food & Beverage deployment validation gate and the **staging infrastructure gates** (Supabase staging project/region, Vercel staging, private Cloudflare R2 bucket, NestJS container host ADR-002, transactional email ADR-009, monitoring destination) remain separate owner decisions.

## Acceptance record

**ACCEPTED BY PROJECT OWNER on 4 December 2026 (P10 C1–C3 only).** Acceptance covers P10 C1–C3 implementation, R9 Construction-specific remediation and database `TEMP`-boundary mitigation, integrity hardening and regression tests, effective-privilege inspection, documentation reconciliation, and the disposable PostgreSQL 16.16 migration and isolation results above. All eight inherited residuals remain open unchanged, **R9** remains a bounded open platform residual (requiring database-owner `TEMP` revocation and no subsequent `TEMP` re-grant to `PUBLIC`, `bomi_app`, or `bomi_login`), P10 C4–C12 remain deferred, and `authority_limits.enforcement` remains `not_enforced`.

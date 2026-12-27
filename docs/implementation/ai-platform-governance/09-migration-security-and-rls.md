# Migration, security and row-level security

**Status:** Migration `0075_ai_platform_governance.sql` and policy `039_ai_platform_governance_rls.sql` are prepared and verified locally on a disposable PostgreSQL instance. They are **not applied to the hosted Supabase project** and no hosted RLS, grant or role change was made for this phase.

## 1. Scope of the database change

The phase builds on the accepted AI infrastructure schema from migration `0074` and policy `038`. It adds no new database roles, no new provider tables and no second task/attempt/citation/review store.

### 1.1 Permissions inserted by `0075`

Five `shared`-duty permissions are inserted; no tenant, user or node grant is created automatically:

| ID | Code |
| --- | --- |
| `11111111-1111-4111-8111-111111111201` | `ai.test_providers` |
| `11111111-1111-4111-8111-111111111202` | `ai.manage_budgets` |
| `11111111-1111-4111-8111-111111111203` | `ai.manage_schedules` |
| `11111111-1111-4111-8111-111111111204` | `ai.submit_workflow` |
| `11111111-1111-4111-8111-111111111205` | `ai.view_usage` |

`bomi.reject_invalid_ai_permission()` is replaced to accept these codes in `ai_permission_grants`. The existing guard against widening or reopening an existing AI grant is preserved.

### 1.2 Tables

Six tables are created, all with `tenant_id NOT NULL`, exact-node `scope_type`/`scope_id` where applicable (allowed nodes: `legal_entity`, `business`, `brand`, `branch`, `location`), and foreign keys scoped to the same tenant.

| Table | Purpose | Key constraints/indexes |
| --- | --- | --- |
| `ai_provider_connection_tests` | Safe synthetic check history; stores only status, latency, allowlisted error code, actor and time. No provider output, prompt or credential. | `(tenant_id, id)` unique; tenant-scoped FKs to connection and model; index `(tenant_id, connection_id, created_at DESC)`. |
| `ai_default_models` | Optional preferred executable model per exact node (form preselection only). | Primary key `(tenant_id, scope_type, scope_id)`; tenant-scoped FK to executable model. |
| `ai_usage_budgets` | Monthly estimated-cost budget per exact node. | Name 1–120 chars; limit `0`–`1,000,000` USD at `numeric(14,6)`; warning threshold 1–100; mode `monitor`/`block_new_runs`; status `active`/`archived`; partial unique index `ai_usage_budgets_one_active_scope_uidx` on `(tenant_id, scope_type, scope_id) WHERE status = 'active'`; scope index. |
| `ai_analysis_schedules` | Recurring advisory analysis definition. | Name 1–120; task key in the five known tasks; `task_version = 1`; parameters JSON object; cadence `daily`/`weekly`/`monthly`; status `active`/`paused`; tenant-scoped model FK; due index on `(status, next_run_at)` semantics via `ai_analysis_schedules_due_idx`. |
| `ai_analysis_schedule_runs` | Idempotency link between one schedule slot and its queued run. | Unique `(tenant_id, schedule_id, scheduled_for)` and unique `(tenant_id, task_run_id)`; tenant-scoped FKs to schedule and task run. |
| `ai_finding_workflow_links` | Provenance link from a reviewed finding to its ordinary workflow task. | Unique `(tenant_id, run_id, finding_index)` and unique `(tenant_id, workflow_task_id)`; tenant-scoped FKs to run, review and workflow task; run and scope indexes. |

Each table has a `BEFORE INSERT OR UPDATE OR DELETE` row trigger calling `bomi.require_ai_infrastructure_function()` so direct DML is refused unless executed by the dedicated owner role.

### 1.3 Functions replaced or created

All functions are `SECURITY DEFINER`, owned by `bomi_ai_task_worker_owner` (NOLOGIN, BYPASSRLS owner role from `0074`), with `SET search_path = pg_catalog` and schema-qualified references.

| Function | Role that may execute | Purpose |
| --- | --- | --- |
| `bomi.reject_invalid_ai_permission()` | trigger only | Extends allowlist for new AI permissions; prevents grant widening. |
| `bomi.assert_ai_usage_budget_available(text, uuid)` | internal only (no app/worker grant) | Exact-node current-month block guard; raises `P0B01`. |
| `bomi.set_ai_default_model(uuid)` | `bomi_app` | Set/update node default after `ai.manage_providers` check; audit `ai_default_model.set`. |
| `bomi.record_ai_provider_connection_test(uuid, uuid, text, integer, text)` | `bomi_app` | Record safe test result after `ai.test_providers` check and active connection/model validation; audit `ai_provider_connection.tested`. |
| `bomi.read_ai_connection_test_target(uuid, uuid)` | `bomi_ai_task_worker` only | Worker-only read of connection/model/credential target after `require_ai_task_worker_caller()`; never executable by `bomi_app`. |
| `bomi.create_ai_usage_budget(...)` | `bomi_app` | Exact-node create; duplicate active budget `23505`; audit `ai_usage_budget.created`. |
| `bomi.update_ai_usage_budget(...)` | `bomi_app` | Update/archive; archived rows cannot reopen (`42501`); audit `ai_usage_budget.updated`. |
| `bomi.create_ai_analysis_schedule(...)` | `bomi_app` | Validates `ai.manage_schedules`, `ai.run_task`, module read, exact node, active model/connection and parameters; audit `ai_analysis_schedule.created`. |
| `bomi.update_ai_analysis_schedule_status(uuid, text)` | `bomi_app` | Pause/resume; audit `ai_analysis_schedule.status_updated`. |
| `bomi.run_ai_analysis_schedule(uuid, timestamptz)` | `bomi_app` | Rechecks permissions/module/budget/active model, queues one durable task run with idempotent slot link, advances `next_run_at`; audit `ai_analysis_schedule.run_queued`. |
| `bomi.enqueue_due_ai_analysis_schedules(integer)` | `bomi_ai_task_worker` only | Worker-only batch enqueue with `FOR UPDATE SKIP LOCKED`, per-schedule outcome capture; no provider I/O. |
| `bomi.create_ai_finding_workflow_task(uuid, integer, text)` | `bomi_app` | Requires `ai.submit_workflow` + `workflow.submit`, succeeded run, accepted review, valid recommendation, not already submitted; inserts ordinary submitted workflow task + link; audit `ai_finding_workflow.submitted`. |
| `bomi.create_ai_task_run(...)` | `bomi_app` | Replaced from `0074`; same signature/returns with the budget guard added before queueing. |
| `bomi.read_ai_usage_summary(text, uuid)` | `bomi_app` | Aggregate-only usage/cost reader filtered by permission and exact node; no output/prompt/citation/credential columns. |
| `bomi.list_ai_usage_budget_progress(text, uuid)` | `bomi_app` | Budgets + current-month spend/run count filtered by exact-node permission. |

`GRANT`/`REVOKE` statements at the end of `0075` revoke `PUBLIC` and the wrong application roles, then grant each function only to its intended role (`bomi_app` or `bomi_ai_task_worker`). `bomi_ai_task_worker_login` receives no direct function or table grant and only inherits the worker role's privileges through its membership. `bomi_ai_task_worker_owner` is granted narrowly on existing workflow objects for the handoff: `SELECT, INSERT` on `public.workflow_tasks`, `SELECT` on `public.workflow_permission_grants`, and `EXECUTE` on `bomi.current_actor_holds_workflow_permission(text, text, uuid)`. It receives no `UPDATE`/`DELETE` on `workflow_tasks` and no grant on `workflow_decisions`.

### 1.4 Audit events

Governance mutations and task/schedule queueing append audit events using the existing `bomi.append_audit_event`: `ai_default_model.set`, `ai_provider_connection.tested`, `ai_usage_budget.created`, `ai_usage_budget.updated`, `ai_analysis_schedule.created`, `ai_analysis_schedule.status_updated`, `ai_analysis_schedule.run_queued`, `ai_finding_workflow.submitted`, plus existing `ai_task_run.queued`. Audit metadata contains ids and safe status/index values, never prompts, output text, credentials or raw HTTP bodies.

## 2. Policy `039`: grants, RLS and policies

### 2.1 Table privileges

`039_ai_platform_governance_rls.sql`:

1. revokes all table privileges on the six new tables from `PUBLIC`, `bomi_app`, `bomi_ai_task_worker`, `bomi_ai_task_worker_login`, `bomi_login`, `bomi_payment_webhook`, `bomi_notification_worker`, `anon`, `authenticated`, `service_role`, `authenticator` (where the roles exist);
2. grants `bomi_app` only **column-level `SELECT`** on safe columns. There is no table-level `SELECT`/`INSERT`/`UPDATE`/`DELETE`; writes are impossible outside owner-bound functions;
3. enables and **forces** `ROW LEVEL SECURITY` on all six tables;
4. creates exactly one `SELECT` policy per table, plus two provider-test read policies on the existing `0074` tables;
5. makes no changes to `ai_provider_credentials`, which remains deny-all with zero policies and no `bomi_app` grant.

`bomi_app` column grants by table:

- `ai_provider_connection_tests`: `id, tenant_id, connection_id, model_id, status, latency_ms, error_code, tested_by_user_account_id, created_at`
- `ai_default_models`: `tenant_id, scope_type, scope_id, model_id, updated_by_user_account_id, updated_at`
- `ai_usage_budgets`: `id, tenant_id, name, scope_type, scope_id, monthly_limit_usd, warning_threshold_percent, enforcement_mode, status, owner_user_account_id, created_at, updated_at`
- `ai_analysis_schedules`: `id, tenant_id, name, task_key, task_version, model_id, scope_type, scope_id, parameters, cadence, next_run_at, last_run_at, last_task_run_id, status, created_by_user_account_id, owner_user_account_id, created_at, updated_at`
- `ai_analysis_schedule_runs`: `id, tenant_id, schedule_id, task_run_id, scheduled_for, triggered_by_user_account_id, created_at`
- `ai_finding_workflow_links`: `id, tenant_id, run_id, review_id, workflow_task_id, finding_index, finding_text, scope_type, scope_id, submitted_by_user_account_id, created_at`

### 2.2 RLS policies

Every policy requires `bomi.is_active_member(tenant_id)`, `tenant_id = bomi.current_tenant_id()`, and an exact-node role check through `bomi.current_actor_holds_ai_permission(...)`.

| Policy | Table | Required authority at the row's node |
| --- | --- | --- |
| `ai_provider_connection_tests_select` | `ai_provider_connection_tests` | `ai.manage_providers` OR `ai.test_providers` OR `ai.read`, and the referenced connection must exist in the same tenant with the same node. |
| `ai_default_models_select` | `ai_default_models` | `ai.manage_providers` OR `ai.run_task` OR `ai.review_output` OR `ai.read`, and the referenced model must match tenant and exact node. |
| `ai_usage_budgets_select` | `ai_usage_budgets` | `ai.manage_budgets` OR `ai.view_usage` OR `ai.read`. |
| `ai_analysis_schedules_select` | `ai_analysis_schedules` | `ai.manage_schedules` OR `ai.run_task` OR `ai.review_output` OR `ai.read`. |
| `ai_analysis_schedule_runs_select` | `ai_analysis_schedule_runs` | Same set at the parent schedule's node, with matching tenant schedule. |
| `ai_finding_workflow_links_select` | `ai_finding_workflow_links` | `ai.review_output` OR `ai.submit_workflow` OR `ai.run_task` OR `ai.read`. |
| `ai_provider_connections_test_select` | `ai_provider_connections` (existing) | `ai.test_providers` only — lets a tester choose a connection without receiving broader management/task/output authority. |
| `ai_executable_models_test_select` | `ai_executable_models` (existing) | `ai.test_providers` only — lets a tester choose an active model for the probe. |

Policies are `FOR SELECT TO bomi_app` only. There are no write policies on any table. `ai_default_models` and `ai_provider_connection_tests` policies correlate to the referenced parent row so a caller cannot read orphaned/cross-node metadata by id.

### 2.3 Database-side permission checks

In addition to RLS, every write RPC independently checks an active membership and the required exact-node permission (via `bomi.current_actor_holds_ai_permission`) before mutating. `create_ai_task_run` and `run_ai_analysis_schedule` check the task's module read permission, `ai.run_task`, the selected active executable model/connection and the exact-node budget guard. Tenant isolation is enforced by joining/filtering on `bomi.current_tenant_id()` and tenant-scoped composite foreign keys.

Important boundary: on hosted Supabase the `postgres` principal has `rolbypassrls=true` and can bypass RLS. Operational changes to protected tables must therefore go through application APIs or reviewed operator functions/SQL, never ad-hoc queries under an assumed app-role restriction. The disposable test runs as non-bypass roles and separately asserts role attributes for `bomi_app` and `bomi_login`.

## 3. Security invariants verified locally

The disposable PostgreSQL script (`scripts/database/ai-platform-governance-disposable-test.mjs`) creates a real Postgres container, applies the accepted baseline schema and `0074`/`038`, then `0075`/`039`, provisions `bomi_ai_task_worker_login` with hardened attributes and tests as `bomi_app` and `bomi_ai_task_worker`.

| Invariant | Evidence in disposable test |
| --- | --- |
| Five new permissions exist uniquely; no automatic grants. | `assertSchemaAndPrivileges` query on `permissions`. |
| All six tables have `relrowsecurity=true` and `relforcerowsecurity=true`. | `pg_class` assertion per table. |
| `bomi_app` has no table-level `SELECT`/`INSERT`/`UPDATE`/`DELETE`; worker roles have no privileges on the six governance tables. | `has_table_privilege` assertions. |
| Each new table has exactly one `SELECT` policy (and no write policy). | `pg_policies` assertion. |
| App RPCs execute only by `bomi_app`; worker RPCs only by `bomi_ai_task_worker`; login inherits neither directly; internal helpers execute by neither. | `has_function_privilege` assertions across all functions. |
| Credentials remain deny-all to `bomi_app`; usage summary return type has no `output`, `record`, `ciphertext`, `iv`, `tag` or `prompt` columns. | Final privilege and return-type checks in `assertSchemaAndPrivileges`. |
| Restricted actor cannot set default model, record a test, create a schedule, read worker test target, or submit a finding to workflow (`42501`). | Restricted-actor `expectSqlState` cases across scenarios. |
| Cross-tenant isolation: tenant B sees zero rows in budgets, provider tests, default models and schedules, and gets `42501` from tenant A's usage summary. | Tenant B assertions. |
| Budget guard blocks only the exact node with active `block_new_runs`; monitor never blocks; other node unaffected. | Monitor queue succeeds; switching to `block_new_runs` raises `P0B01` at A and still queues at A2. |
| Schedule slot is idempotent (`23505` on duplicate) and paused schedules cannot queue (`23514`). | Schedule scenario. |
| Worker-only provider test target exposes credential only in worker session; app and restricted worker contexts denied. | `read_ai_connection_test_target` calls under app/worker/restricted sessions. |
| Workflow handoff produces an ordinary `submitted` task + link, rejects duplicate (`23505`), submitter cannot approve own task (`42501`), independent reviewer approval transitions task to `approved`, and count of `inventory_items` remains 1. | Handoff/approval/no-side-effect scenario. |
| Completion/review/usage aggregates work through the existing worker lifecycle and return tokens. | Worker claim, context record, complete, review, usage summary calls. |

Command run: `node scripts/database/ai-platform-governance-disposable-test.mjs` → `PASS disposable AI platform governance SQL verification`.

### Server-side governance security checks (unit/HTTP tests)

- `platform-governance.spec.ts`: synthetic probe reads target and commits the worker transaction **before** provider I/O; never returns or logs the credential; maps provider failures to allowlisted codes without provider content; rejects mismatched tenant/connection/model or non-`business_owned` ownership before calling the provider; missing worker pool/config maps to 503 and worker permission error to 403; RPC error mapping (`42501`→403, `P0B01`→409 budget, `23505`→409 conflicts, `23514`/`22P02`→400, `P0002`→404); usage/budget progress mapping including zero-limit handling.
- `ai-governance-http.spec.ts`: unauthenticated requests to all new governance endpoints return `401` before any database work (server started with no `DATABASE_URL`); malformed bodies/params and unknown fields return `400` before permission/database work.
- `task-runs.spec.ts`: `P0B01` maps to `409 ai_usage_budget_reached`; idempotency and permission errors remain distinct.
- `ai-schedule-runner.service.spec.ts`: runner uses worker role inside a bounded transaction, commits after the RPC, rolls back on error, and remains disabled unless **both** `AI_TASK_WORKER_ENABLED` and `AI_SCHEDULE_RUNNER_ENABLED` are literal `true`.
- Web helpers: no formatting helper accepts/returns credential fields; error messages avoid echoing stored secrets.

## 4. Hosted application procedure (requires separate approval)

The following is an operator runbook, not performed in this phase.

1. **Obtain explicit owner approval** for applying `0075` and `039` to hosted Supabase project `wadhuazwjgyvdcfceunu`. Confirm the runtime baseline `9b96ede` (migration `0074`/policy `038`) is present and healthy.
2. **Snapshot/backup first** (pre-migration schema/ACL snapshot and database backup/point-in-time restore confirmation). Record baseline row counts only as needed; do not copy production data into evidence.
3. **Keep both worker gates off** (`AI_TASK_WORKER_ENABLED=false`, `AI_SCHEDULE_RUNNER_ENABLED=false`) and make no hosted Render/Vercel deployment before or during database preparation.
4. **Apply using the reviewed operator wrapper** because hosted `postgres` lacks direct schema creation/membership privileges. Apply `database/migrations/0075_ai_platform_governance.sql`, then `database/migrations/0076_ai_schedule_catchup_clamp.sql`, then `database/policies/039_ai_platform_governance_rls.sql`, in the same controlled window, under the operator role context. Do not run these files through the repository’s read-only verify helper or any other ad hoc direct-SQL apply path.
5. **Verify after migration (schema, ACL, grants, ownership):**
   - five new permission rows exist and no grants were auto-created;
   - six new tables exist, owned by `bomi_ai_task_worker_owner`, with forced RLS and one `SELECT` policy each; zero policies on `ai_provider_credentials`;
   - `bomi_app` has no table-level privilege on the new tables and has the column-level `SELECT` lists from `039`; worker/login roles have no direct grants;
   - function ownership/EXECUTE matches the app/worker/internal split; `PUBLIC` has no execute;
   - the existing `0074` tables/functions and non-AI tables are unchanged except the two added provider-test SELECT policies and the replaced `create_ai_task_run` / `reject_invalid_ai_permission` functions;
   - audit event writes work for one synthetic governance mutation only if explicitly approved for that window (otherwise defer writes to deployment smoke).
6. **Deploy only after verification passes**, in the order in `11-deployment-rollback-and-activation.md`. If any check fails, stop, leave worker/scheduler disabled, and follow rollback options.
7. **Record evidence** (schema/ACL snapshot hashes, check results, deployment IDs) without secrets or production business data.

### Hosted rollback considerations

- **Code rollback:** revert Render/Vercel to the accepted `9b96ede` runtime build. The new schema is additive; old code does not call the new endpoints/functions. The replaced `create_ai_task_run` remains compatible with old callers (same signature/returns). This is the first-line rollback and avoids dropping data.
- **Flags off:** set `AI_TASK_WORKER_ENABLED=false` and `AI_SCHEDULE_RUNNER_ENABLED=false` via per-key Render env updates (never full replacement); schedules stop being enqueued; existing queued runs remain durable.
- **Full database rollback:** no down migration is shipped for `0075` because dropping evidence/history tables after live use is destructive and requires an owner decision. If a pre-deployment rollback is required before real use, a reviewed down script must remove the six tables/functions/policies, revoke the owner's new workflow grants, restore the `0074` definitions of `bomi.create_ai_task_run` and `bomi.reject_invalid_ai_permission`, and remove the five inserted permissions. Prefer restoring the verified pre-apply snapshot only when no post-apply data must be kept. Never drop tables casually after schedules/runs/workflow links exist.

## 5. Explicit non-changes

- No change to accepted baseline provider credential encryption, SSRF/endpoint validation, task lifecycle/retry/cancellation, RLS policies for existing AI tables (other than the two additive test-read policies in `039`), or existing permissions' meanings/IDs.
- No new role, extension (beyond those already installed), database, paid service, queue or external network call in SQL.
- No hosted migration, hosted RLS, production grant, production schedule or provider call was executed for this documentation phase.

# Architecture and system boundaries

## 1. Objective and invariants

BOMI has one central intelligence platform shared by Inventory, Commerce, Procurement, Operations and Finance. A module may contribute a use case, a context manifest, presentation and an approved handoff into ordinary workflow, but it must not add a separate provider adapter, credential store, queue, scheduler, billing calculation or execution path.

The phase preserves these invariants:

1. **Advisory only.** AI output is unverified advice. It never autonomously changes stock, prices, orders, payments, refunds, procurement documents, journals, permissions or other consequential records. Humans approve findings, and ordinary BOMI workflow permissions/approvals still apply.
2. **Tenant and business isolation in depth.** Tenant and exact-node checks exist in the database (forced RLS plus `SECURITY DEFINER` RPC checks), in the API/service layer (session-bound checks and validation) and in the UI (permission-filtered navigation, data and actions). Frontend filtering is never the security boundary.
3. **One credential boundary.** Provider credentials stay encrypted and write-only in `ai_provider_credentials`, which remains deny-all to `bomi_app`. No response, list, UI helper or log returns credential material.
4. **One execution path.** All direct and scheduled analysis runs are durable `ai_task_runs` rows processed by the existing opt-in worker and provider gateway. Schedules only enqueue normal task runs.
5. **Opt-in production processing.** The task worker stays disabled unless explicitly enabled. Recurring scheduling requires a second explicit gate, so enabling the worker does not start recurring processing by accident.
6. **No unnecessary infrastructure.** The phase reuses the existing NestJS server, Next.js PWA, PostgreSQL/Supabase, Render and existing worker database login. It adds no paid service, queue product or provider.

## 2. Component map

```text
                         Browser (Next.js PWA)
  /intelligence  <---- one shared governance + task workspace
  Module pages   <---- compact entry panel -> /intelligence?task=...&scope=...
        |
        | authenticated BFF requests (no credentials in browser)
        v
  apps/web/src/lib/ai-workspace.server.ts
  apps/web/src/lib/ai-governance.ts
        |
        v
  NestJS API: apps/server/src/api/ai.controller.ts
  - auth guard + Zod validation + permission lookup
  - platform-governance.ts (governance service + synthetic probe orchestration)
  - task-runs.ts (queue/list/detail/review/cancel/usage/workflow links)
        |                                   |
        | app session (bomi_app, RLS)       | worker database login
        v                                   v
  PostgreSQL/Supabase                 AiTaskWorkerDatabasePool
  - 0074 provider infrastructure      (bomi_ai_task_worker role)
  - 0075 governance schema/RPCs             |
  - 039 forced RLS/column grants            +--> AiScheduleRunnerService (double-gated,
        ^                                   |    enqueue only, no provider I/O)
        |                                   +--> AiTaskWorkerService (disabled unless
        |                                        AI_TASK_WORKER_ENABLED=true)
        |                                             |
        |                                             v
        |                                    existing provider gateway
        |                                    (OpenRouter / Groq / private
        |                                     OpenAI-compatible, SSRF checks)
        |
        +-- provider test: app permission lookup -> worker RPC read target ->
            worker transaction COMMIT -> decrypt in server memory -> fixed synthetic
            provider probe -> second app session records safe result
```

### Server responsibilities

| Component | Responsibility |
| --- | --- |
| `ai.controller.ts` | Existing and new `/api/v1/ai/*` routes. Validates ids/bodies before database work, enforces auth and permission checks, coordinates the two-session synthetic provider check. |
| `platform-governance.ts` | Governance RPC orchestration, provider test target validation/decryption/probe, safe provider-test error code mapping, default model, usage summary, budgets, schedules, schedule runner RPC boundary and finding→workflow handoff. |
| `task-runs.ts` | Existing task-run lifecycle. Now accepts `P0B01` from `create_ai_task_run` as `409 ai_usage_budget_reached`, includes permission-filtered workflow links in run detail and exposes usage via the governed summary RPC. |
| `ai-schedule-runner.service.ts` | Optional timer that calls only the worker-only `bomi.enqueue_due_ai_analysis_schedules(integer)` RPC inside a bounded worker transaction. Never calls a provider, never logs prompts/data, logs only summary counts. |
| `ai-task-worker.service.ts` | Existing provider worker. Remains disabled unless `AI_TASK_WORKER_ENABLED=true`; no change to its execution path. |

### Database responsibilities

| Concern | Enforcement |
| --- | --- |
| Tenant scope | Every new table carries `tenant_id`; composite references tie child rows to the same tenant. RLS also checks `tenant_id = bomi.current_tenant_id()` and active membership. |
| Exact-node scope | Each governance record has a `scope_type`/`scope_id`; SQL function checks and RLS policies call `bomi.current_actor_holds_ai_permission(code, scope_type, scope_id)`. There is no wildcard or "any child" inheritance in these checks. |
| Writes | Direct table DML is revoked from `PUBLIC`, `bomi_app`, worker roles and other API roles. `bomi.require_ai_infrastructure_function()` only permits writes from the NOLOGIN `bomi_ai_task_worker_owner` via owner-bound `SECURITY DEFINER` functions. |
| Reads | `bomi_app` receives column-level SELECT only on safe columns; the six new tables have forced RLS with one SELECT policy each. `ai_provider_credentials` remains deny-all with no `bomi_app` grant. |
| Credentials | Material is read only through worker-only `bomi.read_ai_connection_test_target(uuid, uuid)`. App RPCs never return ciphertext/IV/tag/fingerprint. |
| Audit | Governance mutations and handoffs append audit events through existing `bomi.append_audit_event`. |

## 3. Key flows

### 3.1 Safe provider connection check

1. App session verifies the connection exists in the tenant and the actor holds `ai.test_providers` at the connection's exact node.
2. Server opens a worker database session, sets tenant/user context, calls worker-only `bomi.read_ai_connection_test_target(connectionId, modelId)`, verifies the returned tenant/connection/model match the request and `ownership === "business_owned"`, then commits.
3. Worker transaction ends before any provider network I/O.
4. Server decrypts the credential in memory and calls the existing provider gateway with a fixed, non-business synthetic prompt (`{"ok":true}`), output cap ≤64 tokens, timeout 20s.
5. Outcome is reduced to `{status, latencyMs, errorCode}` from a safe allowlist. Provider content, prompt and credential are never stored or returned.
6. A second app session records the outcome through `bomi.record_ai_provider_connection_test`, which rechecks permission and active connection/model.

### 3.2 Manual and scheduled task runs

- **Manual run:** `POST /api/v1/ai/task-runs` checks `ai.run_task` and module permission at the exact node, calls `bomi.create_ai_task_run(...)`. SQL validates the task, node, active compatible model, parameters and exact-node budget guard before inserting a durable queued run. Idempotency remains scoped by tenant/user/node/key.
- **Scheduled run:** `POST /api/v1/ai/analysis-schedules/:id/run` or the worker-only scheduler RPC calls `bomi.run_ai_analysis_schedule(...)`. SQL rechecks active schedule, `ai.manage_schedules`, `ai.run_task`, module permission, active model/connection and the exact-node budget guard; it then inserts a normal queued task run and an idempotency link for the schedule slot.
- **Execution:** unchanged existing worker path claims a queued run, executes through the provider gateway, records attempts/citations/usage, and completes or fails closed. Human review remains separate and required for provenance and handoff.

### 3.3 Usage/cost and budgets

- Usage is aggregated from `ai_task_run_attempts` only (no output, prompts or credentials) through `bomi.read_ai_usage_summary`.
- Budgets are active/archived rows at one exact node with one active budget per `(tenant, scope_type, scope_id)`.
- `block_new_runs` is checked inside both `create_ai_task_run` and `run_ai_analysis_schedule` against current-month `SUM(attempts.estimated_cost_usd)` at that exact node. `monitor` warns in the UI only.
- Budget enforcement never touches operational records and never runs provider cancellation; existing runs are not interrupted.

### 3.4 Reviewed finding to ordinary workflow

- `POST /api/v1/ai/task-runs/:id/workflow` calls `bomi.create_ai_finding_workflow_task`.
- SQL requires `ai.submit_workflow` and `workflow.submit` at the run's exact node, a `succeeded` run with output, an `accepted` or `accepted_with_changes` review, and a valid recommendation index.
- It inserts an ordinary `workflow_tasks` row with status `submitted` and a provenance link in `ai_finding_workflow_links`. It grants the AI owner no UPDATE/DELETE on workflow tasks and does not create decisions. Approval remains a separate normal workflow decision by another authorised actor.

## 4. Boundary rules for future modules

A module may:

- declare a task key/context manifest served by the shared AI platform;
- show the shared `ModuleIntelligencePanel` entry point on its own page when both module read and an AI permission exist at the same node;
- deep-link to `/intelligence?task=<taskKey>&scopeType=<nodeType>&scopeId=<id>#analysis-tasks` to preselect a task and node;
- render read-only links/status from approved governance endpoints where the module has permission;
- rely on the existing approved finding→workflow handoff for actions.

A module must not:

- add its own provider adapter, credential store, key configuration, outbound HTTP client to an AI provider, billing logic, queue, timer or schedule runner;
- read provider credential tables or bypass `platform-governance.ts`;
- write AI output directly into its operational tables;
- rely on hidden UI controls as authorization;
- add a separate background loop; scheduling belongs to the shared double-gated runner and durable `ai_task_runs`.

## 5. Deployment boundary

The repository contains the prepared migration/policy and local tests. The hosted environment remains on the accepted baseline until an owner approves and an operator applies `0075`/`039` through the reviewed operator wrapper, verifies schema/ACL/grants, deploys the application code and completes smoke checks with worker/scheduler flags still disabled. See `09-migration-security-and-rls.md` and `11-deployment-rollback-and-activation.md`.

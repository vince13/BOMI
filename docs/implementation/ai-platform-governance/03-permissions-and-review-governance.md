# Permissions, exact-node rules and review governance

## 1. New granular AI permissions (`0075`)

Migration `0075_ai_platform_governance.sql` inserts five `shared`-duty permissions. They are not auto-granted to any tenant, role or node.

| Permission id | Code | Plain purpose |
| --- | --- | --- |
| `11111111-1111-4111-8111-111111111201` | `ai.test_providers` | Send one tiny synthetic, non-business probe through an active business-owned connection/model and record the safe outcome. No business analysis, no stored provider output. |
| `11111111-1111-4111-8111-111111111202` | `ai.manage_budgets` | Create, update and archive monthly AI usage budgets at one exact node. |
| `11111111-1111-4111-8111-111111111203` | `ai.manage_schedules` | Create, pause/resume and manually trigger recurring analysis schedules at one exact node. |
| `11111111-1111-4111-8111-111111111204` | `ai.submit_workflow` | Send a reviewed AI recommendation into ordinary workflow as a submitted task, together with `workflow.submit` at the same node. |
| `11111111-1111-4111-8111-111111111205` | `ai.view_usage` | View aggregate token, estimated cost and budget progress at one node without receiving raw task-run outputs. |

Existing baseline permissions remain relevant: `ai.manage_providers`, `ai.run_task`, `ai.review_output`, `ai.read`, `ai.register_model`, `ai.record_analysis`, `ai.propose_configuration`, `ai.review_proposal`, `ai.record_activation`.

`bomi.reject_invalid_ai_permission()` was extended to allow these five codes in AI permission grants. An existing AI grant cannot be widened (tenant, actor, permission, scope or owner change, or reopening a revoked grant) through an UPDATE.

## 2. Scope semantics

- A permission is evaluated at the **exact scope** of the record: one of `legal_entity`, `business`, `brand`, `branch`, `location`, with a specific `scope_id`.
- Parent, child or sibling scopes do not inherit each other for AI/governance operations. A business manager grant does not authorise a branch budget or another business.
- A tenant-wide grant (`scope_type = tenant`) is a real scope where supported by existing baseline code; it is not treated as a wildcard for these exact-node AI checks. The UI only offers nodes returned by effective permissions and the API/SQL verify the record's exact node.
- Every operation also requires an active tenant membership for the current user and a valid tenant context. Cross-tenant record ids are either refused (`403`/`42501`) or returned as not found (`404`) without existence disclosure.
- The rule is enforced in SQL functions/RLS, in controller permission checks, and reflected in UI action visibility. Hiding a button is convenience only.

## 3. API permission matrix

“Anywhere” means at least one active grant of the listed code; a scoped query additionally requires a grant at that exact node. Read/list endpoints apply an `anyOf` permission check and then RLS/query filtering limits rows to the caller's nodes and tenant.

| Endpoint | Read/write | Required permission(s) |
| --- | --- | --- |
| `GET /api/v1/ai/provider-connection-tests` | Read | Any of `ai.test_providers`, `ai.manage_providers`, `ai.run_task`, `ai.review_output`, `ai.read`; row visibility is further limited by RLS to `ai.manage_providers` / `ai.test_providers` / `ai.read` at the connection node. |
| `POST /api/v1/ai/provider-connections/:id/test` | Write / synthetic probe | `ai.test_providers` at the connection's exact node; active business-owned connection and active model on that connection. |
| `GET /api/v1/ai/default-models` | Read | Any of `ai.manage_providers`, `ai.run_task`, `ai.review_output`, `ai.read` at the node. |
| `POST /api/v1/ai/default-models` | Write | `ai.manage_providers` at the model's exact node; active model on active connection. |
| `GET /api/v1/ai/usage-budgets` | Read | Any of `ai.view_usage`, `ai.manage_budgets`, `ai.read` at the node. |
| `POST /api/v1/ai/usage-budgets` | Write | `ai.manage_budgets` at the request's exact node. |
| `POST /api/v1/ai/usage-budgets/:id` | Write | `ai.manage_budgets` at the existing budget's exact node (SQL recheck; archived budget cannot reopen). |
| `GET /api/v1/ai/analysis-schedules` | Read | Any of `ai.manage_schedules`, `ai.run_task`, `ai.review_output`, `ai.read` at the node. |
| `POST /api/v1/ai/analysis-schedules` | Write | `ai.manage_schedules` **and** `ai.run_task` at the exact node, plus the task's module read permission at that node. |
| `POST /api/v1/ai/analysis-schedules/:id/status` | Write | `ai.manage_schedules` at the schedule's exact node. |
| `POST /api/v1/ai/analysis-schedules/:id/run` | Write (queue) | `ai.manage_schedules` and `ai.run_task` at the schedule's exact node, plus task module permission; active schedule/model/connection and budget guard. |
| `POST /api/v1/ai/task-runs/:id/workflow` | Write (handoff) | `ai.submit_workflow` **and** `workflow.submit` at the run's exact node; succeeded run, accepted/accepted-with-changes review, valid recommendation index, not already linked. |
| `GET /api/v1/ai/usage` | Read | Any of `ai.view_usage`, `ai.manage_budgets`, `ai.run_task`, `ai.review_output`, `ai.read` at the node. |
| `GET /api/v1/ai/task-runs`, `GET /api/v1/ai/task-runs/:id` | Read | Any of `ai.run_task`, `ai.review_output`, `ai.read` at the run node. Workflow links in detail require one of `ai.submit_workflow`, `ai.review_output`, `ai.run_task`, `ai.read`. |
| `POST /api/v1/ai/task-runs` | Write (existing) | `ai.run_task` at the exact node, task module permission, active compatible model, exact-node budget guard. |
| `POST /api/v1/ai/task-runs/:id/review` | Write (existing) | `ai.review_output` at the run node; reviewer must be a different actor from the requester. |
| Existing provider/model routes | Read/write (baseline) | Unchanged (`ai.manage_providers`, etc.). |

## 4. Row-level security and database-side permissions

Policy `039_ai_platform_governance_rls.sql` revokes all table privileges on the six new tables from `PUBLIC`, `bomi_app`, `bomi_ai_task_worker`, `bomi_ai_task_worker_login` and other API roles, then grants only column-level SELECT to `bomi_app` and enables/forces RLS.

| Table | `bomi_app` SELECT policy allows at row node |
| --- | --- |
| `ai_provider_connection_tests` | `ai.manage_providers` OR `ai.test_providers` OR `ai.read` at the connection's node, and connection row exists. |
| `ai_default_models` | `ai.manage_providers` OR `ai.run_task` OR `ai.review_output` OR `ai.read` at the model/node, with model id/scope matching. |
| `ai_usage_budgets` | `ai.manage_budgets` OR `ai.view_usage` OR `ai.read` at the budget's node. |
| `ai_analysis_schedules` | `ai.manage_schedules` OR `ai.run_task` OR `ai.review_output` OR `ai.read` at the schedule's node. |
| `ai_analysis_schedule_runs` | Same set at the parent schedule's node. |
| `ai_finding_workflow_links` | `ai.review_output` OR `ai.submit_workflow` OR `ai.run_task` OR `ai.read` at the link's node. |

Additional policies from `039`:

- `ai_provider_connections_test_select`: lets `ai.test_providers` read active connection metadata at its node for a connectivity check without granting provider-management/task/output authority.
- `ai_executable_models_test_select`: same for active executable model metadata needed to choose a test model.

Other invariants:

- `ai_provider_credentials` remains deny-all with zero policies and no `bomi_app` table grant.
- New table writes are only possible inside owner-bound `SECURITY DEFINER` functions owned by `bomi_ai_task_worker_owner`; triggers reject direct DML.
- App RPCs execute only by `bomi_app`. `bomi.read_ai_connection_test_target(uuid, uuid)` and `bomi.enqueue_due_ai_analysis_schedules(integer)` execute only by `bomi_ai_task_worker`. Internal helpers `bomi.assert_ai_usage_budget_available` / `bomi.reject_invalid_ai_permission` are not granted to app or worker. The login role inherits only what is granted to `bomi_ai_task_worker` plus its role membership; verification tests assert direct table/func access boundaries.
- No new database roles are created; the existing dedicated `bomi_ai_task_worker_login` design is reused.

## 5. Review lifecycle and separation of duties

| Step | Rule |
| --- | --- |
| Queue | Requester needs `ai.run_task` + task module permission at exact node. Output is labelled `ai_generated`. |
| Execute | Only the opt-in worker claims/executes via worker RPCs and existing provider gateway. |
| Review | A **different actor** holding `ai.review_output` at the run node records one decision: `accepted`, `accepted_with_changes` or `rejected`, with non-empty bounded conclusion. Duplicate review returns `409 ai_task_already_reviewed`. |
| Provenance | A recorded review sets display provenance `human_reviewed_ai`; output bytes, attempts, usage and citations are unchanged. Operational records remain untouched. |
| Handoff | Only `accepted`/`accepted_with_changes` on a `succeeded` run enables sending a recommendation through `ai.submit_workflow` + `workflow.submit`. `rejected` cannot be handed off. |
| Workflow approval | The generated workflow task starts as `submitted`; the submitter cannot approve their own task; an independent workflow approver decides it using ordinary workflow permissions (`workflow.approve`). |

`human_reviewed_ai` is a provenance label, not a human-entered operational record, and never implies that the AI output was applied to stock, orders, payments or ledgers.

## 6. Suggested grant patterns (owner decision)

These are illustrative least-privilege patterns, not automatic grants:

- **Business owner / AI administrator:** `ai.manage_providers`, `ai.test_providers`, `ai.run_task`, `ai.review_output`, `ai.view_usage`, `ai.manage_budgets`, `ai.manage_schedules`, `ai.submit_workflow` at the intended business node(s), plus matching module reads and `workflow.submit` for handoff.
- **Analyst / requester:** `ai.run_task`, `ai.read` and module read(s) at the exact business node.
- **Independent reviewer:** `ai.review_output`, `ai.read`, optionally `ai.view_usage` and `ai.submit_workflow` + `workflow.submit` where handoff is expected, but not `ai.run_task` or provider management.
- **Restricted employee:** `ai.read` (plus `ai.view_usage` only if usage/cost should be visible) and their own module reads. No provider, budget, schedule, workflow-handoff, task-run or review permissions.
- **Budget/schedule operator:** add `ai.manage_budgets` and/or `ai.manage_schedules` + `ai.run_task` + task module permission as needed; no provider-management credential access required.

Access management grants are provisioned through existing BOMI access-management flows; migration `0075` intentionally creates no default grants.

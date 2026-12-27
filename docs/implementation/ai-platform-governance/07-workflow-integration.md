# Human-approved workflow integration specification

## 1. Purpose

Reviewed AI recommendations can be sent into BOMI's ordinary Workflow module as ordinary **submitted** tasks. This is a handoff of a human-approved finding, not an automated action and not a new approval path: Workflow ownership, assignment, decisions and `workflow.approve` remain the only workflow approval mechanism. No inventory, order, price, payment, refund, procurement, ledger or permission record is changed by the handoff.

## 2. Preconditions enforced in SQL

`POST /api/v1/ai/task-runs/:id/workflow` with body `{ "findingIndex": <0..100>, "title"?: "<trimmed 1..500>" }` calls `bomi.create_ai_finding_workflow_task(target_run_id, target_finding_index, task_title)`. The owner-bound `SECURITY DEFINER` function verifies all of the following inside the database transaction:

1. Active tenant membership and current tenant/user context.
2. The run exists in the caller's tenant (otherwise the permission check fails with `42501`).
3. Caller holds `ai.submit_workflow` at the run's **exact** `scope_type`/`scope_id`.
4. Caller holds `workflow.submit` at the same exact node (`bomi.current_actor_holds_workflow_permission`).
5. The run status is `succeeded` and `output IS NOT NULL`.
6. A human review row exists for the run with decision `accepted` or `accepted_with_changes`. A `rejected` or missing review fails with `23514`.
7. `findingIndex` is a non-negative integer within the run output's `recommendations` array length (the API validation schema also bounds it to 0–100).
8. The selected recommendation has a string `text`.
9. This `(tenant_id, run_id, finding_index)` has not already been sent; duplicates fail with `23505`.

The optional title is trimmed and capped at 500 characters; if omitted/blank, the title is `Follow up AI finding: <recommendation text>` capped at 500 characters.

## 3. What is created

Inside the same transaction, `create_ai_finding_workflow_task`:

1. Inserts an ordinary row in the existing `public.workflow_tasks` table with:
   - `tenant_id` = current tenant;
   - `title` = cleaned title;
   - `status` = `'submitted'`;
   - `scope_type`/`scope_id` = the AI run's exact node;
   - `submitted_by` = current user account;
   - `owner_user_account_id` = current user account.
2. Inserts one row in `public.ai_finding_workflow_links`:
   - `run_id`, `review_id`, `workflow_task_id`, `finding_index`, `finding_text` (the selected recommendation text, non-empty up to 4,000 chars), exact node, `submitted_by_user_account_id`, `created_at`;
   - unique `(tenant_id, run_id, finding_index)` and unique `(tenant_id, workflow_task_id)`.
3. Appends audit event `ai_finding_workflow.submitted` on `ai_task_run` with `workflow_task_id`, `link_id`, `finding_index`.
4. Returns `{ workflow_task_id, link_id }`.

No workflow decision row is created automatically. The submitter cannot approve their own task through the ordinary Workflow rules; a different reviewer with `workflow.approve` at the node must decide it. The disposable SQL test verifies:
- the generated task starts as `submitted` with the session actor as submitter;
- submitter's direct `workflow_decisions` insert for their own task fails with `42501`;
- a reviewer with `workflow.approve` can approve it and status becomes `approved`;
- a restricted user without `ai.submit_workflow`/`workflow.submit` gets `42501`;
- a duplicate handoff of the same finding gets `23505`;
- the synthetic `inventory_items` count remains unchanged (no operational side effect).

## 4. API mapping and response

Success: HTTP `201` with `{ ok: true, workflowTaskId, linkId }`.

Error mapping from `createFindingWorkflowTask` in `platform-governance.ts`:

| SQL/condition | HTTP / code |
| --- | --- |
| Missing/invalid auth | `401` from guard. |
| Invalid body (`findingIndex` missing/out of schema, extra fields, bad title) | `400` validation before database work. |
| Missing permission(s), run not in tenant, or unauthorized node | `403 permission_denied` (message explains both AI and workflow permissions are needed). |
| Run not succeeded, no output, no accepted review, invalid recommendation index/text | `400 ai_finding_not_ready` (message: only a recommendation from a succeeded analysis with an accepted human review can be sent to workflow). |
| Duplicate `(run_id, finding_index)` | `409 ai_finding_already_submitted`. |
| Run not found (`P0002`, where surfaced) | `404 ai_record_not_found`. |
| Dependency/configuration errors | `503 ai_governance_unavailable` where mapped by governance error mapping. |

The route validates the run UUID with `ParseUUIDPipe` and the body with `aiFindingWorkflowCreateSchema` (`strict()`).

## 5. Read visibility of workflow links

`GET /api/v1/ai/task-runs/:id` requires task-run visibility (`ai.run_task`, `ai.review_output` or `ai.read` at the run's node) and returns `workflowLinks` only when the caller also holds one of:

- `ai.submit_workflow`
- `ai.review_output`
- `ai.run_task`
- `ai.read`

at the run's exact node. Otherwise `workflowLinks` is returned as an empty array. The query reads from `ai_finding_workflow_links`, which is tenant-filtered and protected by forced RLS (`ai_finding_workflow_links_select`). This is separate from the SQL function's write permission (`ai.submit_workflow` + `workflow.submit`), so a reader can see that a finding was sent without being able to send one.

## 6. UI

In `ProviderInfrastructure.tsx`:

- Expanding a task run calls the detail endpoint and renders `WorkflowHandoff` when recommendations or existing links exist.
- `WorkflowHandoff` shows:
  - heading **Human-approved workflow handoff** and an advisory notice that a reviewed recommendation becomes an ordinary submitted task, Workflow permissions/approvals still apply, and no operational record changes automatically;
  - for succeeded runs without an accepted review: "Record an accepted human review before sending a finding to Workflow.";
  - for users without `ai.submit_workflow` at the run's node: "You can view handoff status but you do not hold permission to send findings to Workflow at this level." (no send buttons);
  - each recommendation with either a **Send finding to Workflow** button (only when `canSubmit` at the run's exact node, review accepted, run succeeded, and not already linked), or a **Sent to Workflow** status with an **Open Workflow to track it** link to `/workflow` and sent time, or "Not sent to Workflow"/"Waiting for an accepted human review";
  - `workflowLinks` without recommendations (e.g. historical outputs with links only) as a read-only list of linked finding text;
  - inline error alert (`role="alert"`) mapped through `governanceHandoffError`/`friendlyInfrastructureError` for `409`/`403`/`400`/validation errors.
- After a successful send it reloads run detail, shows the linked state, and calls the shared success toast/confirmation: "Finding sent to Workflow as an ordinary submitted task. A person with workflow responsibility must assign and approve it; no operational record has changed." No optimistic insertion or success message occurs on failure; the button shows busy state and disables while the request is in flight.

The governance E2E scenario verifies an accepted, succeeded run with two recommendations shows two send buttons; sending the first shows "Finding sent to Workflow", a **Sent to Workflow** status, and a `/workflow` link. The restricted-employee E2E verifies no send buttons appear and the explanatory read-only text is visible.

## 7. Database privilege boundary

`0075` grants the AI owner role only the narrow workflow access required for this bridge:

- `GRANT SELECT, INSERT ON TABLE public.workflow_tasks TO bomi_ai_task_worker_owner;`
- `GRANT SELECT ON TABLE public.workflow_permission_grants TO bomi_ai_task_worker_owner;`
- `GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_workflow_permission(text, text, uuid) TO bomi_ai_task_worker_owner;`

The AI owner receives **no UPDATE or DELETE** on `workflow_tasks` and no grant on `workflow_decisions`. The only mutation made by the bridge is inserting a new submitted task and its provenance link; status transitions and approvals remain through ordinary Workflow RPCs/rules. All new AI tables remain SELECT-only to `bomi_app` and are written only through owner-bound functions.

## 8. Limitations and non-goals

1. **One task per recommendation per run.** Sending recommendation 0 twice conflicts; sending recommendations 0 and 1 creates two distinct workflow tasks (one each). There is no "send all" bulk action and no link back to update the workflow task from later AI output.
2. **No title editor in the first UI.** The API accepts an optional title, but the current button asks the server to derive the title from the recommendation text; no separate title input is shown in the first phase.
3. **No automatic assignment or notification.** The task is submitted and visible under ordinary Workflow permissions; no notification is sent and no workflow approver is auto-assigned.
4. **No edits to recommendation text.** The stored `finding_text` and workflow title derive from the reviewed output; a human can edit/act on the Workflow task using ordinary workflow features if available. The AI output/review itself is never mutated.
5. **Workflow availability.** If the target workflow tables/functions are absent or the workflow permission helper is unavailable, the handoff fails closed (permission/config error); no operational record is written.
6. **Advisory boundary preserved.** Handoff never executes an inventory movement, purchase order, journal, payment, refund, price change, permission grant or any other operational change. The only side effect is the ordinary submitted workflow task and its provenance link/audit event.

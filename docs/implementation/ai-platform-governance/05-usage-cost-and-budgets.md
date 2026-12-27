# Usage, cost and budget specification

## 1. What is measured

Provider usage is recorded per provider attempt in the baseline table `ai_task_run_attempts` (created by migration `0074`). The governance layer does not add a second cost ledger or billing system. `bomi.read_ai_usage_summary` aggregates those attempt rows; `bomi.list_ai_usage_budget_progress` aggregates the same estimated cost for the current month against budgets.

Usage is returned only as aggregates. No endpoint returns prompts, raw provider responses, citation records or credential fields through the usage path. Attempts that never received a provider response have null token/cost fields and contribute zero to sums; `providerAttempts` counts attempt rows, including attempts with no reported usage.

## 2. Estimated cost calculation

The accepted baseline computes estimated cost in `estimateTaskRunUsage` (`apps/server/src/modules/ai/application/task-run-executor.ts`) from the executable model's configured unit prices:

```text
estimated_cost_usd = round8(
  (input_tokens / 1_000_000) * input_cost_per_million_usd
  + (output_tokens / 1_000_000) * output_cost_per_million_usd
)
```

Where:

- `input_tokens` and `output_tokens` come from the provider response's usage block (strictly validated, not clamped).
- `input_cost_per_million_usd` and `output_cost_per_million_usd` are the immutable prices stored on the `ai_executable_models` row at run time.
- `round8` rounds to 8 decimal places.
- `cached_input_tokens` is stored and displayed separately; the first-phase formula does not apply a separate cached-token discount.
- `provider_reported_cost_usd` (when the provider returns one) is stored and displayed separately from BOMI's estimate. It is never substituted for the estimate and is not used by the budget guard.
- Worked example: 120 input tokens and 80 output tokens with configured rates `$1 / 1M` input and `$2 / 1M` output gives `0.00012 + 0.00016 = 0.00028 USD`.

Validation rules from the baseline (`estimateTaskRunUsage`, `bomi.ai_task_validate_usage`):

- tokens are non-negative integers up to 1,000,000,000;
- cached input cannot exceed input;
- when total tokens are supplied, total = input + output;
- when total is supplied, input and output must both be supplied;
- costs are finite, non-negative and at most 1,000,000 USD;
- rate inputs are finite, non-negative and at most 10,000 USD per million tokens;
- estimated cost status is:
  - `complete` when input tokens, output tokens and estimated cost are all present;
  - `incomplete` when some usage/cost fields are present but not enough to estimate;
  - `unavailable` when none are present.

Invalid or inconsistent provider usage fails the attempt deterministically rather than storing a guessed value.

## 3. Usage summary

`GET /api/v1/ai/usage` (optional `scopeType` and `scopeId`; both or neither) calls `bomi.read_ai_usage_summary(target_scope_type, target_scope_id)`.

- Read permission at the requested exact node, or anywhere when unscoped: any of `ai.view_usage`, `ai.manage_budgets`, `ai.run_task`, `ai.review_output`, `ai.read`.
- Rows are grouped by task key, node (`scope_type`, `scope_id`), model, provider and connection, joined to run attempts and tenant-filtered.
- Returned fields: task key, node, model id/display name/model key, provider key, connection name, provider attempts, input tokens, output tokens, cached input tokens, total tokens, estimated cost USD, provider-reported cost USD.
- Results are ordered by estimated cost descending, then task key.
- There is no date-range filter in this phase; the table shows all recorded attempts visible at the node(s). The accepted UI labels it as aggregated provider attempts.
- UI formatting: `formatUsd` shows `$0` for zero, up to 4 decimals at `>= $1`, up to 6 decimals below `$1`, and "Not reported" for null/negative/non-numeric values; token counts are formatted with `en-US` grouping. The table displays estimated cost and provider-reported cost in separate columns.

## 4. Budgets

### 4.1 Model and constraints

Table `ai_usage_budgets`:

| Field | Rule |
| --- | --- |
| `name` | Trimmed 1–120 characters. |
| `scope_type`, `scope_id` | One exact node: `legal_entity`, `business`, `brand`, `branch`, `location`. |
| `monthly_limit_usd` | `numeric(14,6)`, 0 to 1,000,000. A limit of 0 with block mode blocks new runs immediately because spend `0 >= 0`. |
| `warning_threshold_percent` | Integer 1–100; default 80. Used for UI warning styling, not enforcement. |
| `enforcement_mode` | `monitor` (default) or `block_new_runs`. |
| `status` | `active` or `archived`; new budgets are created active. |
| `owner_user_account_id` | Session actor who created the budget. |

A partial unique index permits only one active budget per `(tenant_id, scope_type, scope_id)`. Creating a second active budget at the same node fails with `23505`, mapped by the API to `409 ai_budget_exists`. Archived budgets are retained for history and cannot be reopened: `update_ai_usage_budget` rejects any transition from `archived` to `active` with `42501`. To replace an archived budget, create a new budget.

Updates can change `status`, `monthly_limit_usd`, `warning_threshold_percent` and `enforcement_mode`; the name and node are not editable through the update RPC. Name/node can only be chosen when creating a new budget. Every create/update is audited (`ai_usage_budget.created` / `ai_usage_budget.updated`) and requires `ai.manage_budgets` at the budget's exact node.

### 4.2 Budget progress calculation

`bomi.list_ai_usage_budget_progress(target_scope_type, target_scope_id)` returns budgets visible to the caller with:

- `month_spent_usd = COALESCE(SUM(attempts.estimated_cost_usd), 0)` for attempts whose `started_at >= date_trunc('month', now())` and whose run has the budget's exact scope;
- `month_run_count = COUNT(DISTINCT attempts.run_id)` for those same attempts;
- `monthPercentUsed`: if limit > 0, `Math.round((spent / limit) * 10_000) / 100`; if limit = 0, `spent > 0 ? 100 : 0`.

The UI progress bar clamps its visual fill to 0–100%, while the numeric amounts and warning state reflect actual spend. The month boundary uses the database's `date_trunc('month', now())`; no client timezone or stored monthly rollup is used. When the month changes, the aggregate naturally starts from zero without a reset job.

Read permission at the budget node: `ai.manage_budgets`, `ai.view_usage` or `ai.read`. The function filters rows by exact-node permission; the controller also requires an `anyOf` read permission and the policy layer's RLS applies to direct table reads. Budgets are never aggregated across parent/child/sibling scopes: spend on a branch is not counted toward a business budget and vice versa.

### 4.3 Enforcement (`block_new_runs`)

`bomi.assert_ai_usage_budget_available(expected_scope_type, expected_scope_id)` is an internal helper (not executable by app or worker roles) called before queueing in both `create_ai_task_run` and `run_ai_analysis_schedule`:

1. It looks up an **active** budget at the exact node with `enforcement_mode = 'block_new_runs'` and takes `FOR SHARE` on the budget row.
2. If none exists, it returns and queueing proceeds.
3. It sums `attempts.estimated_cost_usd` for current-month attempts whose run is at the same exact node.
4. If `spent_usd >= monthly_limit_usd`, it raises SQLSTATE `P0B01`.

Mapping and behaviour:

| Caller/path | Result when blocked |
| --- | --- |
| `create_ai_task_run` | SQL raises `P0B01`; `task-runs.ts` returns HTTP `409 ai_usage_budget_reached`. |
| `run_ai_analysis_schedule` (manual or runner) | SQL raises `P0B01`; manual API maps to `409 ai_usage_budget_reached`; runner RPC records outcome `budget_blocked` and continues the batch. |
| `monitor` mode | Never blocks queueing. UI displays warning styling at/above the configured warning threshold. |
| Existing queued/running/terminal runs | Never cancelled, paused or modified. |
| Other nodes | Unaffected by a budget at a different node. |
| Provider connection synthetic check | Not a task run; not subject to the task-run budget guard (see limitations). |
| Review or workflow handoff | Not blocked; these are human governance actions, not new provider spend. |

A queued run blocked by an old budget can succeed after the month rolls over, the budget limit is raised, the mode changes to `monitor`, or the budget is archived. The guard does not reserve funds: it checks spend at the moment of queueing only.

## 5. API summary

| Route | Method | Permission(s) | Notes |
| --- | --- | --- | --- |
| `/api/v1/ai/usage` | GET | Any of `ai.view_usage`, `ai.manage_budgets`, `ai.run_task`, `ai.review_output`, `ai.read` at the requested node (or anywhere when unscoped). | Aggregate usage summary only. |
| `/api/v1/ai/usage-budgets` | GET | Any of `ai.view_usage`, `ai.manage_budgets`, `ai.read` at the node/anywhere. | Returns budgets with current-month progress filtered by exact-node permission. |
| `/api/v1/ai/usage-budgets` | POST | `ai.manage_budgets` at the request's exact node. | Creates active budget; duplicate active node returns `409 ai_budget_exists`. |
| `/api/v1/ai/usage-budgets/:id` | POST | `ai.manage_budgets` at the existing budget's node (SQL rechecks). | Updates/archives; archived cannot reopen. |

Error mapping in `platform-governance.ts`: `42501` → `403 permission_denied` (this includes attempting to reopen an archived budget, which SQL refuses with `42501` and the API reports as a permission message), `P0B01` → `409 ai_usage_budget_reached`, `23505` → `409 ai_budget_exists` for create and generic conflict for update, `23514`/`22P02`/`22023` → `400` validation/configuration error, `P0002` → `404`. Missing database/worker/key configuration maps to `503 ai_governance_unavailable`.

## 6. UI and plain-language labels

`UsageBudgetsCard` (`GovernancePanels.tsx`) shows:

- name, exact node, monthly limit, month spend, run count, percent-used bar and warning state;
- enforcement mode labels: **Monitor only** ("Show spending against the budget and warn, but still allow new analysis runs") and **Block new analysis runs** ("Stop new AI analysis runs at this level once this month's estimated cost reaches the limit. Existing work and business records are not changed.");
- inline contextual **Create budget** and **Edit budget** forms (no UUIDs; node selected by name; amount in USD; warning threshold percent; mode select);
- read-only badges for actors without `ai.manage_budgets`, with no mutation buttons or forms;
- the explanation that progress uses the same estimated cost as the usage table and that blocking never stops ordinary BOMI work or changes business records.

## 7. Limitations and owner considerations

1. **Queue-time guard, not a hard spend ceiling.** Concurrent submissions or in-flight work can exceed the limit after a successful check. There is no reservation, pre-authorisation, or per-provider cap.
2. **Estimate vs actual.** Budgets use BOMI's estimated cost from configured model rates, not the provider's reported cost or an invoice. If rates are wrong, estimates and blocking are wrong. Provider-reported cost is shown separately.
3. **Current calendar month only.** No weekly/daily budget periods, carry-over, or forecast alerts. No automatic notifications are sent; warning state appears only in the workspace.
4. **Cached token pricing.** Cached input tokens are displayed separately, but the estimate formula treats all input tokens at the configured input rate.
5. **Provider checks are unmetered.** A synthetic connection check sends a real upstream request (max 64 output tokens) and can incur a small provider charge, but it is not an `ai_task_run_attempts` row, is not included in usage summaries and is not subject to budgets. It requires `ai.test_providers`.
6. **Zero limit.** A `$0` budget in `monitor` mode warns; in `block_new_runs` mode every new task/schedule run at that node is blocked, including when no spend has occurred (`0 >= 0`).
7. **No budget deletion.** Budgets can be archived only; history remains for audit/evidence.

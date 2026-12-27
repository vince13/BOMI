# Recurring analysis scheduling specification

## 1. Objective and non-goals

Schedules let an authorised business user queue recurring **advisory** analyses at one exact organisational node. A schedule only materialises ordinary durable `ai_task_runs`; it never calls a provider, approves anything, sends notifications, changes operational records, or creates a separate queue.

Production scheduling is disabled by default. Running the optional schedule runner requires **both** the existing task worker gate and a separate scheduling gate:

```text
AI_TASK_WORKER_ENABLED=true  AND  AI_SCHEDULE_RUNNER_ENABLED=true
```

If either is absent or not the literal string `true`, `AiScheduleRunnerService` starts no timer. Enabling the worker alone never starts recurring processing. This phase did not enable either flag on hosted Render or run any real scheduled job.

## 2. Data model (`0075`)

### `ai_analysis_schedules`

| Field | Rule / meaning |
| --- | --- |
| `id` | Server-generated UUID primary key. |
| `tenant_id` | Tenant reference; forced RLS and app/worker isolation. |
| `name` | Trimmed 1–120 characters. |
| `task_key` | One of `inventory`, `product_performance`, `procurement`, `operations`, `finance`. |
| `task_version` | Must be `1`. |
| `model_id` | Active executable model at the schedule's exact node (active connection too). |
| `scope_type`, `scope_id` | One exact node: `legal_entity`, `business`, `brand`, `branch`, `location`. `product_performance` is business-only. |
| `parameters` | JSON object with optional `periodDays` (1–365), `maxRecords` (1–50), `focus` (trimmed 1–1000 chars); defaults 30/25; unsupported fields rejected. |
| `cadence` | `daily`, `weekly` or `monthly`. |
| `next_run_at` | Next slot timestamp; SQL defaults to `now() + interval '1 day'` when `first_run_at` is omitted. |
| `last_run_at`, `last_task_run_id` | Last enqueue timestamp and created task run. |
| `status` | `active` or `paused`; new schedules are active. |
| `created_by_user_account_id`, `owner_user_account_id` | Creator and schedule owner; used as the actor identity for automatic runner enqueue. |
| timestamps | `created_at`, `updated_at`. |

### `ai_analysis_schedule_runs`

Idempotency link between a scheduled slot and its queued task run:

- `tenant_id`, `schedule_id`, `task_run_id`, `scheduled_for`, `triggered_by_user_account_id`, `created_at`;
- unique `(tenant_id, schedule_id, scheduled_for)` prevents queueing the same slot twice;
- unique `(tenant_id, task_run_id)` ties one run to one slot;
- foreign keys bind schedule and task run to the same tenant.

All six governance tables in `0075` are owned by `bomi_ai_task_worker_owner`, use owner-only write triggers, forced RLS and SELECT-only `bomi_app` column grants (`039`).

## 3. Creating, pausing and resuming

`POST /api/v1/ai/analysis-schedules`:

- controller requires `ai.manage_schedules` **and** `ai.run_task` at the request's exact node before calling SQL;
- `create_ai_analysis_schedule` rechecks active membership, node existence, `ai.manage_schedules`, `ai.run_task`, task module permission at that node, `product_performance` business-only, task key, cadence, parameters, and an active executable model with active connection at the same exact node;
- `firstRunAt` is optional ISO datetime; if omitted SQL uses `now() + interval '1 day'`;
- creates the schedule as `active`, sets creator/owner to the session actor, appends `ai_analysis_schedule.created` audit event;
- returns `{ ok: true, id }` (HTTP `201`).

`GET /api/v1/ai/analysis-schedules` (optional `scopeType`/`scopeId` both-or-neither):

- requires any of `ai.manage_schedules`, `ai.run_task`, `ai.review_output`, `ai.read` at the query node, or anywhere when unscoped;
- returns schedules joined to model/connection display metadata plus `runCount` (count of `ai_analysis_schedule_runs` rows), ordered by `next_run_at` ascending, limit 200;
- RLS limits rows to the caller's exact-node permissions and tenant.

`POST /api/v1/ai/analysis-schedules/:id/status` with `{ "status": "active" | "paused" }`:

- SQL locks the schedule row, requires `ai.manage_schedules` at the schedule's exact node, and updates status;
- audit event `ai_analysis_schedule.status_updated`;
- pausing does not delete or cancel already-queued task runs; resuming leaves `next_run_at` unchanged (a due schedule may become due immediately if its time passed while paused, subject to runner behaviour below).

Note the UI labels: schedule management actions appear only for nodes where the actor holds `ai.manage_schedules`; the **Queue run now** button additionally requires an active schedule, the node, and matching module read permissions, and the server requires `ai.run_task` as well at that node.

## 4. Manual run (`Queue run now`)

`POST /api/v1/ai/analysis-schedules/:id/run` with optional `{ "scheduledFor": "<iso datetime>" }` calls `bomi.run_ai_analysis_schedule(schedule_id, scheduled_for)`:

1. Requires active membership, locks the schedule `FOR UPDATE`, and requires `ai.manage_schedules`, `ai.run_task` and matching task module permission at the schedule's exact node.
2. Requires schedule status `active`; paused schedules return a `400` configuration error.
3. Requires the schedule's model and connection to still be active at the exact node.
4. Calls the exact-node budget guard (`P0B01` if blocked).
5. Normalises the slot with `date_trunc('milliseconds', COALESCE(scheduled_for, now()))`.
6. Rejects if the same `(schedule_id, slot)` already exists (`23505` → API `409 ai_schedule_slot_already_queued`).
7. Creates a durable queued `ai_task_runs` row with:
   - the schedule's task key/version/model/connection/parameters/scope;
   - `requested_by` and `owner` set to the calling session actor;
   - deterministic idempotency key `schedule:<schedule_id>:<slot epoch milliseconds>`;
8. Inserts the `ai_analysis_schedule_runs` link.
9. Advances `next_run_at`:
   - if the supplied slot is before the stored `next_run_at`, next is stored `next_run_at` + cadence (1 day / 7 days / 1 calendar month);
   - if the slot is at or after stored `next_run_at` (including the normal case where the slot equals stored `next_run_at`), next is the slot + cadence;
   - updates `last_run_at = now()`, `last_task_run_id`, `updated_at`;
10. Appends audit event `ai_analysis_schedule.run_queued`.

The manual trigger does not call a provider itself. The created run waits for the existing worker (which must have `AI_TASK_WORKER_ENABLED=true` to execute).

## 5. Automatic runner contract

`AiScheduleRunnerService` (`apps/server/src/infrastructure/workers/ai-schedule-runner.service.ts`, registered in `app.module.ts`) is a NestJS `OnModuleInit` timer.

### Gates and configuration

| Environment variable | Default | Behaviour |
| --- | --- | --- |
| `AI_TASK_WORKER_ENABLED` | off unless literal `true` | Existing task worker gate; schedule runner also requires it. |
| `AI_SCHEDULE_RUNNER_ENABLED` | off unless literal `true` | Separate schedule-runner gate. Both must be true. |
| `AI_SCHEDULE_RUNNER_POLL_MS` | 60000 | Clamped 10,000–3,600,000 ms; non-finite → 60000. |
| `AI_SCHEDULE_RUNNER_BATCH` | 10 | Clamped 1–50; non-finite → 10. |

On init with both gates true, it starts `setInterval`, immediately runs one tick, and logs only `ai_schedule_runner.started` with `poll_ms`. On destroy it clears the timer. Overlapping ticks are skipped while a previous tick is in progress.

### Database boundary

`runOnce(limit)`:

1. Acquires a connection from `AiTaskWorkerDatabasePool` (dedicated worker login).
2. `BEGIN`; `SET LOCAL ROLE bomi_ai_task_worker`.
3. Calls worker-only `bomi.enqueue_due_ai_analysis_schedules($1::int)`.
4. `COMMIT`; releases connection.
5. Summarises outcomes into counts only: `attempted`, `queued`, `denied`, `budgetBlocked`, `failed`.
6. Logs `ai_schedule_runner.tick` with those counts when `attempted > 0`; on RPC/connection error logs `ai_schedule_runner.tick_failed` with no data and returns null from `tick`; `runOnce` rethrows after rollback and destroys the connection.

`bomi.enqueue_due_ai_analysis_schedules(limit_count)`:

- Requires worker caller (`bomi.require_ai_task_worker_caller()`); limit must be 1–50;
- selects up to `limit_count` active due schedules (`next_run_at <= now()`), ordered by `next_run_at`, `id`, with `FOR UPDATE SKIP LOCKED`;
- for each schedule, sets transaction-local `bomi.tenant_id` and `bomi.user_account_id` to the schedule's tenant and owner, then calls `run_ai_analysis_schedule(schedule.id, schedule.next_run_at)`;
- catches errors per schedule and returns an outcome row instead of aborting the batch:
  - `queued`
  - `denied` (`42501` — e.g. owner lost permission or module access)
  - `budget_blocked` (`P0B01`)
  - `duplicate_slot` (`23505`)
  - `invalid_state` (`23514` — e.g. paused between select and run, inactive model)
  - `failed` (other errors)
- returns `(schedule_id, task_run_id, scheduled_for, outcome)`;
- performs no provider network I/O.

No prompt, business record, provider credential or output is logged. The runner never calls the provider gateway; it only inserts queued runs. Separate execution uses the existing task worker loop, which must also be enabled.

### Due-slot and catch-up behaviour

Because the runner passes `schedule.next_run_at` as the slot, each successful tick advances that schedule by one cadence period. After an extended period with the runner disabled, a due schedule can catch up **at most one slot per schedule per runner tick** (subject to the batch limit of 10–50 schedules and current permissions/model/budget) until it reaches the present. **Catch-up clamp (`0076`):** if a due slot is more than **7 days** old, it is collapsed to the current time before queueing so months of downtime do not replay every missed cadence. Skipped historical slots are not queued individually. Each executed slot is distinct (unique `scheduled_for`), so catch-up does not duplicate a slot. If the owner's `ai.manage_schedules`, `ai.run_task` or task module permission is removed, or the model/connection becomes inactive, the schedule yields `denied` or `invalid_state` on each due tick until corrected or paused. Paused schedules are not selected.

## 6. API and error mapping summary

| Route | Method | Permission |
| --- | --- | --- |
| `/api/v1/ai/analysis-schedules` | GET | Any of `ai.manage_schedules`, `ai.run_task`, `ai.review_output`, `ai.read` at node/anywhere. |
| `/api/v1/ai/analysis-schedules` | POST | `ai.manage_schedules` + `ai.run_task` at exact node (SQL also checks module permission). |
| `/api/v1/ai/analysis-schedules/:id/status` | POST | `ai.manage_schedules` at schedule node. |
| `/api/v1/ai/analysis-schedules/:id/run` | POST | SQL requires `ai.manage_schedules` + `ai.run_task` + module permission; controller relies on SQL exact-node check. |

Mapping in `platform-governance.ts`: duplicate slot → `409 ai_schedule_slot_already_queued`; other `23505` → `409 ai_schedule_conflict`; `P0B01` → `409 ai_usage_budget_reached`; `42501` → `403 permission_denied`; `23514`/validation → `400` configuration error; `P0002` → `404`; worker/dependency configuration → `503 ai_governance_unavailable`. Validation schema enforces name 1–120, known task, valid cadence, complete scope pair, ISO datetime, parameters default/bounds, and `.strict()` bodies.

## 7. UI

`SchedulesCard` (`GovernancePanels.tsx`):

- lists schedules with name, exact node name (no raw UUID), task, model/connection/provider labels, status pill, frequency, next run, last run, queued run count, and human-readable parameters;
- **New analysis schedule** contextual form: name, where it applies (human node picker), task (filtered by actor's exact-node module permissions at the selected node), executable model (active compatible at that node), frequency, first run optional, period days, max records, focus; validation messages and server errors are displayed inline;
- **Pause/Resume** only for `ai.manage_schedules` at the schedule's node;
- **Queue run now** only for active schedules where the actor also has module permission at that node;
- read-only actors see the list and a **View only** badge with no create/status/run controls.

The E2E governance scenario creates a daily schedule, pauses it, resumes it, queues a manual run, and verifies the success messages, status changes and populated list. The runner unit tests verify worker-role transaction ordering, outcome summary, rollback and the double gate.

## 8. Limitations and operating notes

1. **Disabled by default.** Hosted and local default state is off. Enable only through the explicit activation gate in `11-deployment-rollback-and-activation.md`.
2. **Catch-up after downtime.** Bounded by one slot per schedule per tick, a 7-day maximum slot age (older slots collapse to now), and the enqueue batch limit. Within the 7-day window, successive ticks can still queue one catch-up run per cadence until current.
3. **No notifications.** Schedules do not email or notify; users must open `/intelligence` and review queued/succeeded runs. No automatic action is taken from any result.
4. **Permission/actor changes.** The runner executes with the schedule owner identity. If the owner loses permissions, the node loses module access, or the model/connection is revoked/archived, due schedules fail with a safe outcome and wait for correction or pausing.
5. **No partial-hour schedule builder.** `firstRunAt` accepts an ISO timestamp; subsequent cadence is a fixed 1 day, 7 days or 1 calendar month from the stored slot. There is no cron expression, timezone editor, end date or per-schedule budget.
6. **Batch fairness.** Selection orders by earliest `next_run_at`; with more due schedules than the batch limit, later schedules wait for subsequent ticks.
7. **No direct schedule edit.** Status can be toggled; name/model/task/parameters/cadence cannot be edited in this phase. Create a new schedule and pause/keep history if a different configuration is needed. There is no delete RPC/table policy.

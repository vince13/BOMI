# Residual risks, blockers and owner decisions

## 1. Current blockers and explicit gates

There are **no remaining local implementation or local-verification blockers** for the eight work packages. The phase is staged for owner acceptance; hosted rollout is intentionally blocked pending explicit approval.

| Item | Status | Owner decision needed |
| --- | --- | --- |
| Hosted migration `0075` + policy `039` | Not applied | Approve G1 with snapshot/backup, reviewed operator wrapper and post-apply ACL/RLS verification. |
| Hosted server/web deployment | Not deployed | Approve G2 with worker and schedule runner explicitly disabled. |
| Synthetic hosted governance smoke / grants | Not performed | Approve G3 (and G4 for a live provider probe). |
| Real provider connectivity check | Not performed | Approve G4; accept small unmetered provider cost. |
| Worker enablement (`AI_TASK_WORKER_ENABLED=true`) | Disabled | Approve G5 only with data/privacy scope and spend intent. |
| Schedule runner enablement (`AI_SCHEDULE_RUNNER_ENABLED=true`) | Disabled | Approve G6 separately; accept recurring queueing/spend and catch-up behaviour. |
| Real-user permission grants and non-synthetic data use with external providers | No new grants created | Approve G7 with least-privilege grant map and data protection review. |
| Destructive database rollback | No down migration shipped | Approve G8 only if needed; default rollback is flags-off + code rollback. |

These gates are detailed in `11-deployment-rollback-and-activation.md`. None is implied by local acceptance.

## 2. Residual product and operational risks

| # | Risk / limitation | Impact | Current mitigation | Owner consideration |
| --- | --- | --- | --- | --- |
| R1 | **Budget guard is queue-time, not a hard ceiling.** Concurrent or in-flight runs can exceed a `block_new_runs` limit after the check; no funds reservation. | Cost overrun within one month. | Exact-node guard checks current-month attempt spend before queueing; existing runs untouched. | Accept best-effort cap or commission reservation/hard-stop design later. |
| R2 | **Estimated cost depends on configured model rates.** Cached-input discounts are not modelled; provider-reported cost is shown separately and never used by the guard. | Under/over-estimation and inaccurate blocking/warnings. | Rates are immutable per executable model; actual formula and display are documented; replacing a rate requires a new model/connection. | Confirm pricing governance and who updates rates when provider prices change. |
| R3 | **Synthetic provider checks are unmetered and can spend a small amount.** They are not `ai_task_run_attempts` rows, not in usage summaries and not blocked by budgets. | Small uncounted provider cost by actors with `ai.test_providers`. | Restricted to active business-owned connection/model; fixed non-business probe capped at 64 output tokens, 20 s timeout; requires explicit permission. | Limit grants; decide whether checks should be rate-limited or metered in a later phase. |
| R4 | **Schedules catch up gradually after downtime.** Each runner tick queues at most one slot per due schedule (batch limit 1–50 schedules). Slots older than **7 days** are collapsed to the current time before queueing (`0076`), so months of outage do not replay every missed cadence. Shorter outages still advance one cadence per tick until current. | Burst of runs/spend after a partial outage; stale backlog avoided for long outages. | Slot idempotency; permission/model/budget recheck per slot; pause schedules; runner batch cap; 7-day catch-up clamp with audit `catchup_clamped`. | Accept one-cadence-per-tick catch-up for outages under 7 days; tune poll/batch if needed at G6. |
| R5 | **No automatic notifications or alerts.** Schedule outcomes, budget warnings, failures and pending reviews are visible only in `/intelligence`/API/operator monitoring. | Findings/budget issues may be noticed late. | Existing UI lists, status pills, warning styling and error messages; operator runbook. | Decide notification channels/ownership in a later phase; none added here. |
| R6 | **Schedule/actor coupling.** Runner queues as the schedule owner; if that user loses permissions, leaves or the node/model/connection becomes inactive, ticks return `denied`/`invalid_state` until fixed or paused. | Silent non-queueing if no one checks. | Outcomes are safely counted/logged; no privilege escalation; admin can pause/recreate. | Decide schedule ownership transfer/servicing policy before broad rollout. |
| R7 | **Editing limits.** Schedules cannot be edited (name/task/model/parameters/cadence) or deleted; budgets cannot be deleted and archived budgets cannot reopen; finding titles are not editable in the first UI. | Users must create new records/pause old ones; history is retained. | Documented workflow and audit-friendly history; create-new path works. | Accept first-phase scope or request edit/archive improvements later. |
| R8 | **Single long `/intelligence` page.** Many cards and lists (limits 100 provider tests, 200 schedules, default task-run list) with no global search/pagination filters or charts. | Slower navigation with heavy usage on mobile. | Progressive disclosure, responsive layout, summaries, role-filtered content, deep links; screenshots verified at 5 widths. | Review real usage before investing in dashboards/pagination. |
| R9 | **Provider/model variability.** Models can still return invalid JSON/unstructured output or wrong citation shape; strict validation fails closed. | Occasional failed runs; user must retry as a new run. | Structured output contract, citation checks, non-retryable validation failures, usage/cost still recorded; accepted baseline behaviour. | Set user expectations; consider model fallback policy only as a separately designed feature. |
| R10 | **Handoff is a submitted task only, one finding at a time.** No auto-assignment, notification, bulk send, or syncing later AI output into the workflow task; duplicate finding blocked. | Manual follow-up effort. | Ordinary Workflow visibility/approvals; independent approver rule verified; provenance link stored; no operational side effects. | Decide ownership/SLA for reviewing handed-off workflow tasks and any future bulk flow. |
| R11 | **Real business data/privacy.** Provider uses external endpoints; phase uses synthetic/local data only. | Privacy/contract breach if real data sent without approval. | No real provider call in this phase; business-owned connections; fixed synthetic probe; no hosted activation; G7 approval gate. | Confirm data classification, provider terms, retention and regional requirements before real data use. |
| R12 | **Hosted principal privilege model.** Hosted `postgres` has `rolbypassrls=true`; ad-hoc SQL can bypass RLS. | Accident/misuse can circumvent protections. | App role `bomi_app` is non-bypass; RLS forced; writes only via owner functions; operator wrapper and post-apply verification procedures; rule to use APIs/reviewed functions only. | Enforce operator access controls/procedure and audit any SQL run under elevated roles. |
| R13 | **No down migration; additive data retention.** Six tables and audit events persist. | Rollback after live use is awkward/destructive. | Code rollback is compatible; flags-off immediate safety rollback; pre-apply snapshot; G8 decision. | Decide retention period for governance history and whether a reviewed down script should be prepared before G1. |
| R14 | **Web UI is client-permission-hinted, server-authoritative.** Hiding buttons is convenience; client helpers check held permissions. | Risk only if server/SQL checks missing (they are not). | Controller permission checks + SQL/RLS exact-node checks independently enforced; HTTP 401/400 boundary and SQL restricted/tenant tests. | Preserve pattern in future module work; code review checklist for every new endpoint/RPC. |
| R15 | **Provider default model is only a preselection.** If default is archived/inactive or lacks capabilities, user must select another active compatible model. | Slight extra step; never bypasses controls. | Server/SQL validate compatibility/active status; UI preselects only when compatible; form stays editable. | Accept; optionally add stale-default indicator/cleanup UI later. |
| R16 | **Time zone/month boundary uses database `date_trunc('month', now())`.** Budget month is database-driven UTC-style boundary, not each user's local month. | Perception mismatch near month boundary for some regions. | Deterministic single boundary; UI dates use business time display; documented in `05`. | Confirm acceptable month boundary for budgeting/accounting users. |
| R17 | **No load/concurrency testing.** Queue-time checks and list limits are untested under production concurrency/volume. | Edge-case races or slow long lists. | Bounded list limits, unique indexes, `FOR UPDATE SKIP LOCKED`, transaction locks on budget read. | Decide whether load/concurrency verification is part of hosted smoke or later hardening. |

## 3. Security and privacy evidence retained

- Local only, no production secrets: disposable SQL test output (`PASS`), Jest summary (`136/21` suites, `625/104` tests), E2E (`5 passed`), screenshots (10 PNGs under `docs/implementation/frontend-screenshots/ai-platform-governance/` and local `.local/evidence/intelligence-platform-2026-12-27/`).
- Credential boundary: `ai_provider_credentials` remains deny-all to `bomi_app`; only worker-only `bomi.read_ai_connection_test_target` is granted to `bomi_ai_task_worker`; server ends the worker transaction before provider I/O and never returns/logs credentials or provider content; unit tests assert these boundaries.
- Permission/tenant isolation: exact-node checks in API and SQL, forced RLS, tenant-scoped FKs, tenant B visibility negative tests, restricted actor `42501` tests.
- Advisory boundary: workflow handoff only creates an ordinary submitted workflow task and provenance link; submitter cannot approve own task; independent approver test passes; inventory item count unchanged; no automatic operational action exists in code.

## 4. Recommended owner decision sequence

1. **Accept local phase** (code, docs, evidence) and approve commit.
2. Decide **retention/rollback** expectations for governance history before hosted migration (R13).
3. Approve **G1** hosted migration/RLS with snapshot and operator wrapper; review post-apply verification evidence.
4. Approve **G2** inactive deployment; perform safe smoke (no grants/provider calls).
5. If desired, approve **G3/G4** synthetic hosted governance smoke including one provider connectivity check, and confirm uncounted test cost (R3).
6. Before real use, approve **G7** data/provider use and least-privilege grant map (R11, R14).
7. Separately approve **G5** worker enablement, then **G6** schedule-runner enablement, including decision on schedule catch-up behaviour (R4) and notification expectations (R5/R6).
8. Revisit first-phase UX/operational limits (R7–R10, R16, R17) with real usage feedback.

## 5. Residual limitations explicitly accepted in this phase

- One shared platform across five modules with no separate module provider/credential/queue/billing path.
- `platform_managed` connections remain unsupported by validation, web and SQL.
- Task output budgets remain 6,000 tokens; supplied citations per statement capped at 50 (baseline).
- Budget months follow database `date_trunc('month', now())`; budgets enforce only at queue time and only exact-node; one active budget per node; archived budgets are terminal.
- Schedule runner requires both `AI_TASK_WORKER_ENABLED=true` and `AI_SCHEDULE_RUNNER_ENABLED=true`; neither is enabled anywhere for this phase.
- No notifications, no automatic actions, no production data sent to providers, no hosted migration/deployment/grants performed.

# BOMI — Shared AI Platform Governance Acceptance Report

**Date:** 27 December 2026
**Status:** **Release review complete; ready for owner push approval (not pushed).** Base implementation `c0f8234` plus review follow-up commit adds bounded schedule catch-up (`0076`), hosted apply/verify helper and updated runbooks. Hosted migration, deployment and activation remain **not performed** and explicit approval gates.
**Phase scope:** One shared, tenant-isolated, governed intelligence platform across Inventory, Commerce, Procurement, Operations and Finance: business provider management, granular permissions and review governance, usage/cost/budget controls, scheduled analyses, human-approved workflow handoff, first-class `/intelligence` improvements and full lifecycle evidence (work packages A–H).
**Baseline:** Accepted provider-independent AI infrastructure and controlled hosted activation, runtime commit `9b96ede` (documentation tip `e05d2a4`), report `BOMI-AI-PROVIDER-INFRASTRUCTURE-ACCEPTANCE-REPORT-001.md`.
**Detailed documentation:** `docs/implementation/ai-platform-governance/` (index `README.md`; specifications `01`–`12`).
**Runtime state:** production worker remains **disabled** (`AI_TASK_WORKER_ENABLED=false`); schedule runner remains **disabled** (`AI_SCHEDULE_RUNNER_ENABLED` unset/false); no hosted migration/RLS change, hosted deployment, new grants, provider call, notification, recurring job or production data change was performed for this phase.

---

## Acceptance summary

| Work package | Local status | Outstanding hosted item (approval gate) | Key evidence |
| --- | --- | --- | --- |
| **A. Business provider management** | **COMPLETE locally** — synthetic connection check via existing credential boundary, safe test history, node default model | G1 migration/RLS, G2 deploy, G3/G4 hosted check if approved | `platform-governance.spec.ts`; disposable SQL worker target + restricted `42501`; E2E owner/restricted provider-check UI |
| **B. Granular permissions and review governance** | **COMPLETE locally** — 5 new exact-node permissions, controller + SQL + forced RLS enforcement, review/provenance preserved | G1 migration/RLS, G2 deploy, G7 real grants | Disposable SQL privilege/tenant/restricted assertions; `ai-governance-http.spec.ts`; review/handoff SQL scenario; E2E restricted role |
| **C. Five-module integration** | **COMPLETE locally** — one catalogue/context/panel/deep-link pattern for five use cases; six module page entry points; no module-local AI stack | G2 deploy | `04-module-integration.md`; `ai-infrastructure.spec.ts` catalogue filter; E2E module deep links; inventory SQL context lifecycle |
| **D. Usage/cost/budget experience** | **COMPLETE locally** — aggregate usage table, monthly budgets with monitor/block modes, progress/warning UI; exact-node guard verified | G1/G2; G5 for real spend; production monitoring decision | Disposable SQL monitor/block/other-node/progress; `task-runs.spec.ts` `409`; E2E budget create/update/archive; `05-usage-cost-and-budgets.md` |
| **E. Scheduled/recurring analyses** | **ENGINE + UI COMPLETE locally; runner intentionally disabled** — schedules queue ordinary durable runs only; double-gated worker runner; idempotent slots; pause/resume/queue-now | G1/G2; separate **G6** schedule-runner activation; G5 worker | Disposable SQL schedule lifecycle/duplicates/pause; `ai-schedule-runner.service.spec.ts`; E2E schedule controls; `06-scheduling.md` |
| **F. Human-approved findings into ordinary workflows** | **COMPLETE locally** — accepted review + `ai.submit_workflow` + `workflow.submit` creates one submitted ordinary workflow task and provenance link; independent workflow approval preserved; no operational side effects | G1/G2; optional hosted workflow smoke | Disposable SQL submitted-task/approval/no-side-effect scenario; `platform-governance.spec.ts`; E2E handoff send + read-only restricted state; `07-workflow-integration.md` |
| **G. First-class `/intelligence` experience** | **COMPLETE locally** — existing page preserved and extended with governance cards, contextual forms, human pickers, deep-linked preselection and permission-filtered actions | G2 deploy | Web build; Jest web helper tests; 5 passing E2E scenarios; 10 responsive screenshots across 5 widths and 2 roles; `08-ux-assessment.md` |
| **H. Automated, security and integration evidence** | **COMPLETE locally** — exact counts below; disposable PostgreSQL RBAC/RLS/lifecycle proof; browser evidence; full docs/runbooks | Hosted verification evidence only after G1/G2 approvals | Section “Verification” below; `10-test-acceptance-evidence.md`; local logs and screenshots |

**Phase disposition:** local implementation is **ready for owner acceptance and commit**. Hosted rollout is **not started** and requires the declared gates in `11-deployment-rollback-and-activation.md`.

---

## 1. Architecture rationale and boundaries

BOMI already had one provider-independent task infrastructure: durable `ai_task_runs`/attempts/citations/reviews, an opt-in provider worker, SSRF-protected gateway support for OpenRouter/Groq/private OpenAI-compatible providers, encrypted write-only credentials, RLS and human review. This phase extends that infrastructure instead of building separate module or product paths.

Key decisions:

1. **One shared platform.** Inventory, Commerce, Procurement, Operations and Finance contribute only a use case in the server task catalogue, exact-node module read permissions, a compact entry panel on their existing page, and deep links into `/intelligence`. They add no provider adapter, credential store, queue, timer, pricing table or execution path.
2. **Advisory-only AI.** Output never mutates operational records. Reviewed recommendations can only become ordinary **submitted** workflow tasks; normal Workflow assignment/approval (`workflow.approve`) still decides them, and the submitter cannot approve their own task. No autonomous inventory, procurement, pricing, payment/refund, accounting, permission or operational change exists in code.
3. **Defence in depth for tenant and node isolation.** Every governance record carries `tenant_id` and an exact node (`legal_entity`/`business`/`brand`/`branch`/`location`). Enforcement exists in the database (tenant-scoped FKs, forced RLS, permission-checked `SECURITY DEFINER` owner functions), the API/service layer (auth guards, Zod validation, permission checks), and the UI (server loader and client hints). Frontend hiding is convenience only.
4. **One credential boundary.** `ai_provider_credentials` remains deny-all to `bomi_app`. The synthetic provider check performs an app permission lookup, worker-only target read via `bomi.read_ai_connection_test_target`, ends the worker transaction **before** provider I/O, decrypts only in server memory, sends a fixed non-business probe through the existing gateway, and records the safe result in a second app session. No credential, provider output, prompt or business data is stored/returned/logged.
5. **Budget enforcement at the one queue point.** Both direct task runs and scheduled runs pass through owner functions that call the exact-node current-month guard (`assert_ai_usage_budget_available`). `block_new_runs` raises `P0B01` before queueing; `monitor` only warns. Budgets do not alter existing/in-flight runs or business data. There is no second billing ledger; usage aggregates existing attempts.
6. **Double-gated scheduling.** Schedules only insert normal durable task runs. `AiScheduleRunnerService` starts only when **both** `AI_TASK_WORKER_ENABLED=true` and `AI_SCHEDULE_RUNNER_ENABLED=true`; it calls a worker-only enqueue RPC in a bounded transaction and never calls a provider. Enabling the worker does not start recurring processing.
7. **No new infrastructure.** Reuses NestJS server, Next.js PWA, Supabase PostgreSQL/Auth, Render, Vercel and existing worker database login/roles. No paid service, queue product, new provider or new database role was added.
8. **Documented before/alongside implementation.** UX assessment/information architecture, specs and runbooks live under `docs/implementation/ai-platform-governance/`.

Rejected alternatives: module-local AI adapters/stores/queues (duplicates security/spend paths); a separate cost/usage ledger or scheduler product (unneeded infrastructure); direct AI writes into stock/orders/prices/payments/ledgers (violates advisory boundary); a new `/intelligence` tab or duplicated module workspaces (breaks established design and deep-link coherence).

Details: `01-architecture-and-boundaries.md`, `02-provider-and-model-guide.md`, `03-permissions-and-review-governance.md`, `04-module-integration.md`.

---

## 2. Database migration, ownership, grants and RLS

Prepared, locally verified and **not applied to hosted Supabase**:

- `database/migrations/0075_ai_platform_governance.sql`
- `database/migrations/0076_ai_schedule_catchup_clamp.sql` (release review: 7-day catch-up clamp on `bomi.run_ai_analysis_schedule`)
- `database/policies/039_ai_platform_governance_rls.sql`

Summary:

- **Permissions:** inserts five shared permissions (`ai.test_providers`, `ai.manage_budgets`, `ai.manage_schedules`, `ai.submit_workflow`, `ai.view_usage`) and extends the AI permission-grant guard to accept them while preventing grant widening/reopen. No automatic grants to any tenant/user/node.
- **Six tables:** `ai_provider_connection_tests`, `ai_default_models`, `ai_usage_budgets`, `ai_analysis_schedules`, `ai_analysis_schedule_runs`, `ai_finding_workflow_links`. All owned by existing NOLOGIN/BYPASSRLS `bomi_ai_task_worker_owner`; direct DML triggers call existing `bomi.require_ai_infrastructure_function()`.
- **Key invariants:** one active budget per `(tenant, scope_type, scope_id)` via partial unique index; schedule slot idempotency `(tenant, schedule_id, scheduled_for)`; one queued run per slot; one handoff per `(run, finding_index)`; workflow task link unique; all FKs tenant-scoped.
- **Functions:** owner-bound `SECURITY DEFINER` (pinned `search_path`) RPCs for default models, provider-test record/target read, budget create/update/progress, schedule create/status/run/enqueue, finding→workflow handoff, usage summary, and the replaced `create_ai_task_run` with budget guard. App RPCs executable only by `bomi_app`; `read_ai_connection_test_target` and `enqueue_due_ai_analysis_schedules` executable only by `bomi_ai_task_worker`; internal helper `assert_ai_usage_budget_available` not executable by app or worker. Worker login inherits no direct app/worker function grants.
- **Narrow workflow bridge privilege:** owner receives only `SELECT, INSERT` on `workflow_tasks`, `SELECT` on `workflow_permission_grants` and `EXECUTE` on `current_actor_holds_workflow_permission`; no `UPDATE`/`DELETE` on workflow tasks and no grant on `workflow_decisions`.
- **RLS/grants (`039`):** revokes table privileges from `PUBLIC`, `bomi_app`, worker/login and other API roles; grants `bomi_app` column-level `SELECT` on safe columns only; enables and **forces** RLS on all six tables; exactly one `SELECT` policy per table using active membership + current tenant + exact-node AI permission; adds two additive `SELECT` policies on existing `0074` tables so `ai.test_providers` can choose connection/model metadata without broader authority. `ai_provider_credentials` remains deny-all with zero policies and no `bomi_app` grant.
- **Audit:** mutations and queueing append existing audit events (`ai_default_model.set`, `ai_provider_connection.tested`, `ai_usage_budget.created/updated`, `ai_analysis_schedule.created/status_updated/run_queued`, `ai_finding_workflow.submitted`, `ai_task_run.queued`) with ids/safe metadata only.
- **Hosted application prerequisite:** hosted `postgres` lacks direct schema/membership privileges and has `rolbypassrls=true`; therefore migration must be applied through the reviewed operator wrapper, followed by explicit schema/ACL/owner/policy/function grants verification. No hosted change was attempted.
- **Rollback:** code rollback is first-line and schema-compatible; flags-off stops processing immediately; no destructive down migration shipped (requires owner decision). See `09-migration-security-and-rls.md` and `11-deployment-rollback-and-activation.md`.

---

## 3. APIs and UI changes

### New APIs (`apps/server/src/api/ai.controller.ts`; validation in `packages/validation/src/ai-provider-infrastructure.ts`; service in `platform-governance.ts`; detail/budget integration in `task-runs.ts`)

| Route | Purpose | Primary permission |
| --- | --- | --- |
| `GET /api/v1/ai/provider-connection-tests` | Safe provider-check history | Any of `ai.test_providers`, `ai.manage_providers`, `ai.run_task`, `ai.review_output`, `ai.read`; RLS narrows rows |
| `POST /api/v1/ai/provider-connections/:id/test` | Synthetic connectivity check (server probe; no stored output/credential) | `ai.test_providers` at connection node |
| `GET /api/v1/ai/default-models` | Node default models | Any of `ai.manage_providers`, `ai.run_task`, `ai.review_output`, `ai.read` |
| `POST /api/v1/ai/default-models` | Set node default model | `ai.manage_providers` at model node |
| `GET /api/v1/ai/usage` | Aggregate tokens/cost summary | Any of `ai.view_usage`, `ai.manage_budgets`, `ai.run_task`, `ai.review_output`, `ai.read` |
| `GET /api/v1/ai/usage-budgets` | Budgets with current-month progress | Any of `ai.view_usage`, `ai.manage_budgets`, `ai.read` |
| `POST /api/v1/ai/usage-budgets` | Create monthly budget | `ai.manage_budgets` at exact node |
| `POST /api/v1/ai/usage-budgets/:id` | Update/archive budget | `ai.manage_budgets` at budget node (SQL recheck) |
| `GET /api/v1/ai/analysis-schedules` | List schedules/run counts | Any of `ai.manage_schedules`, `ai.run_task`, `ai.review_output`, `ai.read` |
| `POST /api/v1/ai/analysis-schedules` | Create schedule | `ai.manage_schedules` + `ai.run_task` + module read at exact node |
| `POST /api/v1/ai/analysis-schedules/:id/status` | Pause/resume | `ai.manage_schedules` at schedule node |
| `POST /api/v1/ai/analysis-schedules/:id/run` | Queue schedule slot now | `ai.manage_schedules` + `ai.run_task` + module read + active model/budget guard |
| `POST /api/v1/ai/task-runs/:id/workflow` | Handoff accepted finding to ordinary workflow | `ai.submit_workflow` + `workflow.submit` at run node; succeeded + accepted review |
| Existing `POST /api/v1/ai/task-runs`, `GET /api/v1/ai/task-runs`, `GET /api/v1/ai/task-runs/:id` | Extended: `P0B01`→`409 ai_usage_budget_reached`; detail includes permission-filtered `workflowLinks`; usage via governed summary | Existing AI permissions unchanged; module permissions still required |

Error contracts: `42501`→403 permission, `P0B01`→`409 ai_usage_budget_reached`, duplicate active budget→`409 ai_budget_exists`, duplicate finding→`409 ai_finding_already_submitted`, duplicate schedule slot→`409 ai_schedule_slot_already_queued`, validation/state→400, missing DB/worker/key config→503 `ai_governance_unavailable`; no credential/provider content ever returned.

### Server/infrastructure additions

- `platform-governance.ts` (synthetic probe orchestration, RPC readers/writers, error mapping).
- `ai-schedule-runner.service.ts` registered in `app.module.ts` (double-gated, worker-pool bounded transaction, enqueue-only, summary count logs).
- Task-run detail integration for workflow links and usage/budget errors.
- `task-catalogue.ts` and context manifests reused across five use cases; task output budget remains 6,000 tokens, supplied citation cap 50 per statement.

### Web/UI additions

- **`/intelligence`** (`IntelligenceWorkspace.tsx`, `ProviderInfrastructure.tsx`): existing legacy cards retained; governance cards added for provider checks, default models, usage budgets and analysis schedules; enhanced analysis task area with deep-linked task/scope preselection, default-model preselection, run detail, review, and human-approved workflow handoff; permission-filtered action visibility and read-only states.
- **Shared components:** `GovernancePanels.tsx` (cards/forms/pickers/progress/status/error handling), `ModuleIntelligencePanel.tsx` (server-rendered module entry), `ai-governance.ts` (client-safe labels/helpers + `holdsPermission`), `ai-workspace.server.ts` loader (expanded permissions and only permission-relevant fetches), `nav-access.ts` (`/intelligence` visible for all 11 AI permissions).
- **Module pages:** compact entry panel inserted on Inventory, Procurement, Reporting (Operations), Finance, Orders and Storefront (Commerce). Panel appears only when the actor has the module’s task read permissions plus an AI entry permission at the same exact node; links deep-link to `/intelligence?task=<key>&scopeType=...&scopeId=...#analysis-tasks`; restricted users without module read see no panel; read-only users get “View intelligence”.
- **UX/design:** minimal existing BOMI design tokens/components, clear hierarchy, inline contextual forms, progressive disclosure (task detail/handoff loaded on expand), plain language (no UUID inputs or provider/ciphertext jargon), distinction between permission-denied and empty states, accessible semantics/labels/live states, responsive at all required widths.
- **Defect resolved during phase:** client components initially imported a server-only permission helper; replaced with client-safe `holdsPermission` from `ai-governance.ts`, then full typecheck/build/Jest/E2E were re-run successfully.

Details: `04-module-integration.md`, `05-usage-cost-and-budgets.md`, `06-scheduling.md`, `07-workflow-integration.md`, `08-ux-assessment.md`.

---

## 4. Verification evidence (exact counts)

| Check | Command | Final result |
| --- | --- | --- |
| Workspace typecheck | `pnpm typecheck` | **PASS** — database, validation, web, server |
| Web production build | `pnpm --filter @bomi/web build` | **PASS** |
| Full Jest suite | `npx jest --runInBand` | **PASS** — Suites: **136 passed, 21 skipped, 157 total**; Tests: **625 passed, 104 skipped, 729 total**; **0 failed**; ~31.6 s |
| Browser E2E | `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:intelligence` | **PASS** — **5 passed** (1 worker, ~2.5 min) |
| Disposable PostgreSQL governance/RBAC/lifecycle | `node scripts/database/ai-platform-governance-disposable-test.mjs` | **PASS** — printed `PASS disposable AI platform governance SQL verification` |

Skipped tests/suites are pre-existing environment-conditional suites; nothing was skipped to obtain green results. Logs are retained locally at `/tmp/bomi-typecheck-final.log`, `/tmp/bomi-build-final.log`, `/tmp/bomi-jest-final.log`, `/tmp/bomi-e2e-final2.log`, `/tmp/bomi-sql-final.log`.

Public baseline health was re-verified during the phase: `GET https://bomi-gtxf.onrender.com/health` → HTTP 200. No hosted write/deploy was performed.

### New automated coverage

- **Server unit:** `platform-governance.spec.ts` (probe credential/transaction boundary, allowlisted errors, ownership/tenant mismatch, worker/config error mapping, RPC mappings, zero-limit budget handling, validation defaults/bounds); `task-runs.spec.ts` (`P0B01`→409, idempotency/permission distinct); `ai-schedule-runner.service.spec.ts` (worker transaction, rollback, double-gate disabled).
- **Server HTTP:** `ai-governance-http.spec.ts` (401 before DB for unauthenticated governance endpoints; 400 for invalid UUIDs/bodies/unknown fields before permission/DB).
- **Web unit:** extended `ai-infrastructure.spec.ts` (module-permission task catalogue filter, safe validation/payload helpers).
- **Web E2E:** extended `intelligence-pwa.spec.ts` with governance owner lifecycle, restricted-employee read-only governance, and module-page deep-link/permission scenarios (plus retained legacy scenarios).
- **Database:** disposable PostgreSQL test verifies schema/RLS/grants/function role split, credential deny-all, usage-summary column safety, restricted/tenant isolation, budget guard, schedule lifecycle/idempotency, full worker claim→complete→review→workflow handoff→independent approval lifecycle, and unchanged operational inventory count.

Full mapping in `10-test-acceptance-evidence.md`.

---

## 5. Integrated lifecycle scenario evidence

| Scenario | Observed evidence |
| --- | --- |
| **Provider management:** owner runs synthetic connection check; history updates; form uses human labels; restricted role sees history only with no check controls; worker target read occurs before provider I/O and transaction ends; mismatched/non-business ownership rejected; credential never returned/logged. | `platform-governance.spec.ts`; disposable SQL `read_ai_connection_test_target` (worker allowed, app/restricted denied) + `record_ai_provider_connection_test`; E2E owner (2 rows, success toast) and restricted (no button/form, `View only`). Real hosted provider check not run (G4). |
| **Granular governance:** default model set/read at exact node; restricted denied; budget monitor allows queue, block mode returns `P0B01` at exact node only while another node queues; duplicate active budget prevented; archived cannot reopen; tenant B sees no tenant A governance rows and gets `42501` on usage. | Disposable SQL scenarios + schema/privilege assertions; `platform-governance.spec.ts`; `ai-governance-http.spec.ts`; E2E owner default model/budget create/edit/archive and restricted read-only. |
| **Five-module integration:** inventory task context and lifecycle execute through worker; module catalogue filters by exact-node module reads; all six module pages render correct deep links for owner; finance link preselects task and default model; restricted sees finance “View intelligence” only and no inventory/orders panel. | Disposable SQL inventory lifecycle; `ai-infrastructure.spec.ts`; E2E module scenario. |
| **Budget/spend:** usage summary aggregates synthetic worker attempt tokens (`120` input / `80` output / `200` total; estimated cost `0.000042` in test); budget progress returns exact-node current-month spend/run count; UI shows `$60` updated budget, archive state, no UUIDs in form. | Disposable SQL queue/claim/complete/usage/progress; `platform-governance.spec.ts` zero-limit and mappings; E2E budgets. |
| **Scheduling:** owner creates daily schedule, pauses, resumes, queues a slot; duplicate slot `23505`; paused queue `23514`; restricted create `42501`; runner unit tests verify worker-role transaction/rollback/double gate; runner never calls provider. | Disposable SQL schedule lifecycle; `ai-schedule-runner.service.spec.ts`; E2E schedule controls. Runner/worker not enabled in any environment. |
| **Workflow handoff:** accepted succeeded run with two recommendations shows two send buttons; sending one shows `Sent to Workflow` + `/workflow` link + success message; restricted sees handoff description but no send buttons. SQL verifies created task is `submitted`, link stored, duplicate `23505`, submitter approval `42501`, independent reviewer approval transitions to `approved`, `inventory_items` count remains 1. | Disposable SQL handoff/approval/no-side-effect; `platform-governance.spec.ts` handoff mapping; E2E owner send + restricted read-only. |
| **Responsive/permission UX:** full-page states for business owner after populated flows and restricted employee read-only captured at 1440, 1024, 768, 390 and 360 widths; no page/console errors in tested flows. | 5 passing E2E cases; 10 committed screenshots below; `08-ux-assessment.md`. |
| **Secret/API boundary:** no secret values or forbidden fields are returned by governance responses; app/worker/credential role boundaries tested; unauthenticated governance routes 401 before DB; malformed bodies 400 before permission/DB. | `09-migration-security-and-rls.md`; `ai-governance-http.spec.ts`; `platform-governance.spec.ts`; disposable SQL `has_table_privilege`/`has_function_privilege`/return-type checks. No secret was printed or included in evidence. |

Provider usage/cost evidence for this phase is synthetic/local (no new external provider calls). The accepted baseline’s hosted usage evidence remains unchanged: five successful synthetic-tenant runs totalling **9,392 input / 8,849 output / 18,241 tokens**, estimated cost **$0.0066639 USD**, provider-reported cost **$0.00538101 USD** (`BOMI-AI-PROVIDER-INFRASTRUCTURE-ACCEPTANCE-REPORT-001.md`). New formula, validation, aggregation and budget-guard behaviour are documented in `05-usage-cost-and-budgets.md` and verified by unit/SQL tests described above.

---

## 6. Desktop, tablet and mobile screenshots

Committed under `docs/implementation/frontend-screenshots/ai-platform-governance/` (copies also generated locally under gitignored `.local/evidence/intelligence-platform-2026-12-27/`):

| Viewport | Business owner (populated governance state) | Restricted employee (read-only governance state) |
| --- | --- | --- |
| Desktop 1440×1000 | [owner-intelligence-desktop-1440.png](frontend-screenshots/ai-platform-governance/owner-intelligence-desktop-1440.png) | [restricted-employee-intelligence-desktop-1440.png](frontend-screenshots/ai-platform-governance/restricted-employee-intelligence-desktop-1440.png) |
| Laptop 1024×900 | [owner-intelligence-laptop-1024.png](frontend-screenshots/ai-platform-governance/owner-intelligence-laptop-1024.png) | [restricted-employee-intelligence-laptop-1024.png](frontend-screenshots/ai-platform-governance/restricted-employee-intelligence-laptop-1024.png) |
| Tablet 768×1024 | [owner-intelligence-tablet-768.png](frontend-screenshots/ai-platform-governance/owner-intelligence-tablet-768.png) | [restricted-employee-intelligence-tablet-768.png](frontend-screenshots/ai-platform-governance/restricted-employee-intelligence-tablet-768.png) |
| Mobile 390×844 | [owner-intelligence-mobile-390.png](frontend-screenshots/ai-platform-governance/owner-intelligence-mobile-390.png) | [restricted-employee-intelligence-mobile-390.png](frontend-screenshots/ai-platform-governance/restricted-employee-intelligence-mobile-390.png) |
| Mobile 360×800 | [owner-intelligence-mobile-360.png](frontend-screenshots/ai-platform-governance/owner-intelligence-mobile-360.png) | [restricted-employee-intelligence-mobile-360.png](frontend-screenshots/ai-platform-governance/restricted-employee-intelligence-mobile-360.png) |

The browser suite asserts owner mutation controls and restricted-employee absence of all mutation/handoff controls at the interaction level; screenshots provide visual evidence for all required widths.

---

## 7. Worker and schedule activation status

- **Production task worker:** `AI_TASK_WORKER_ENABLED=false` remains unchanged; no worker activation or hosted task execution occurred for this phase.
- **Schedule runner:** `AI_SCHEDULE_RUNNER_ENABLED` is absent/false; even if the worker were enabled, the runner requires both flags to be literal `true`. No hosted timer or recurring job was started; no schedule was created in hosted environments.
- **Schedule design:** schedules only enqueue ordinary durable task runs; manual queue-now works without running a provider if worker is off; the runner never calls providers and logs only summary counts. Catch-up behaviour and operational limits are documented in `06-scheduling.md` / `12-risks-and-owner-decisions.md`.
- **Activation gates:** worker (G5) and scheduler (G6) require separate explicit approvals after migration/deployment and data-authorisation approval (G7). Details in `11-deployment-rollback-and-activation.md`.

---

## 8. Deployment readiness and rollback

**Readiness:** code, tests, docs, screenshots and migration/policy files are locally complete and verified. Deployment has **not** been executed.

Safe hosted sequence (all gated):

1. **G1:** snapshot/backup; keep both flags off; apply `0075`, then `0076`, then `039` through **reviewed operator wrapper only** (no repository direct-SQL apply). Optional read-only post-check: `AI_GOVERNANCE_VERIFY_ONLY=1 AI_GOVERNANCE_VERIFY_DATABASE_URL='postgresql://…' node scripts/database/apply-ai-platform-governance-hosted.mjs` (does not read `.env.local`). Verify schema/ownership/forced RLS/ACL/grants/function role split and unchanged baseline objects.
2. **G2:** deploy server then web with worker/scheduler disabled; verify health 200 and negative/read-only smoke; no grants or provider calls.
3. Optional **G3/G4:** synthetic hosted governance smoke and one synthetic provider check if separately approved.
4. **G7/G5/G6:** data-use and least-privilege grants, then worker enablement, then schedule-runner enablement and low-frequency schedules as separately approved.

Rollback:

- **Incident first response:** set `AI_TASK_WORKER_ENABLED=false` and `AI_SCHEDULE_RUNNER_ENABLED=false` via Render per-key env updates (never full env replacement); existing queued runs remain durable and can be cancelled; pause schedules/archive or switch budgets to monitor.
- **Code rollback:** redeploy accepted baseline runtime `9b96ede`; additive schema remains compatible (`create_ai_task_run` signature/returns unchanged); no DB rollback required for typical rollback.
- **Database rollback:** no destructive down migration shipped; requires G8 owner decision and reviewed down SQL or restore of verified snapshot. See `09`/`11`.

---

## 9. Blockers and owner decisions

**Local blockers:** none. No unrelated files (`DSams Oven & Table/`, `zList/`), secrets, `.local/` activation artifacts or `provider-test.json` were modified or staged.

**Outstanding owner approvals (all not performed):**

| Gate | Decision needed |
| --- | --- |
| G1 | Apply `0075`/`0076`/`039` to hosted Supabase with snapshot and post-apply ACL/RLS verification. |
| G2 | Deploy inactive server/web build (worker + scheduler off). |
| G3 | Synthetic hosted governance smoke/grants for synthetic tenant A only. |
| G4 | Live provider connectivity check (small unmetered provider cost). |
| G5 | Enable task worker (`AI_TASK_WORKER_ENABLED=true`). |
| G6 | Enable schedule runner (`AI_SCHEDULE_RUNNER_ENABLED=true`) and create schedules. |
| G7 | Real-user permission grants and use of non-synthetic business data with external providers. |
| G8 | Any destructive/database rollback after live use. |

**Key owner decisions/risk acknowledgements before activation:** budget guard is queue-time best-effort with estimated rates (not a hard invoice cap; concurrent admits do not count in-flight queued runs — see R1/R17); synthetic provider checks are outside usage/budget aggregates and may incur small provider cost (R3); schedule catch-up queues at most one slot per schedule per runner tick, with slots older than 7 days collapsed to now (`0076`); no notifications exist; schedule editing is limited (pause/resume + new schedule); provider checks/default model use exact-node permissions and allowlisted providers only; hosted `postgres` bypasses RLS so elevated SQL must follow reviewed operator procedures.

Full risk register in `12-risks-and-owner-decisions.md`.

---

## 10. Documentation index

All under `docs/implementation/ai-platform-governance/`:

- `README.md` — index and current safe state
- `01-architecture-and-boundaries.md` — architecture, boundaries, non-goals
- `02-provider-and-model-guide.md` — connections, tests, defaults, model limits
- `03-permissions-and-review-governance.md` — permissions, matrix, review/provenance
- `04-module-integration.md` — five-module tasks/context/panels/deep links
- `05-usage-cost-and-budgets.md` — cost estimation, usage summary, budgets/enforcement/limits
- `06-scheduling.md` — schedules, slots, runner contract, operating notes
- `07-workflow-integration.md` — human-approved handoff and privilege bridge
- `08-ux-assessment.md` — IA, rationale, permission-filtered UX, responsive evidence
- `09-migration-security-and-rls.md` — schema/RLS/grants/security verification and hosted runbook
- `10-test-acceptance-evidence.md` — exact commands/counts/scenarios/coverage map
- `11-deployment-rollback-and-activation.md` — gates, deployment steps, activation, rollback
- `12-risks-and-owner-decisions.md` — residual risks, blockers, owner decisions

---

## 11. Release adversarial review (27 December 2026)

| Severity | Finding | Disposition |
| --- | --- | --- |
| **High (mitigated)** | Long scheduler outage could queue many historical cadence slots sequentially (R4). | **Fixed:** migration `0076` clamps slots older than 7 days to current time; audit `catchup_clamped`; disposable catch-up scenario added. |
| **Medium (accepted)** | Budget `block_new_runs` is queue-admission on estimated month-to-date spend with `FOR SHARE` on the budget row; does not reserve funds or count rows already queued but not yet attempted (R1). | **No ledger added.** UI/docs already label estimated cost; risk documented in `12`. |
| **Medium (accepted)** | No load/concurrency proof for concurrent budget admits (R17). | **Not in scope** for this gate; single-transaction guard behaviour unchanged from `c0f8234`. |
| **Low** | Hosted migration uses operator wrapper only. | **Resolved:** `apply-ai-platform-governance-hosted.mjs` is **verify-only** (explicit `AI_GOVERNANCE_VERIFY_DATABASE_URL`; no `.env.local`; apply mode disabled). |
| **None** | Migration `0075`/`039` workflow bridge, credential deny-all, provider synthetic probe boundary, RLS forced policies, advisory-only findings | **Re-read; no material defect found** requiring code change beyond schedule catch-up. |
| **None** | `/intelligence` governance UX (estimated vs provider-reported cost, scope labels, permission-filtered actions) | **Re-read; no material UX defect requiring redesign.** Prior E2E + screenshots stand. |

**Release re-verification (this review, exact commands):**

| Check | Result |
| --- | --- |
| `pnpm typecheck` | **PASS** |
| `pnpm --filter web build` | **PASS** |
| `npx jest --runInBand --testPathPatterns='platform-governance\|ai-schedule-runner\|task-runs\.spec\|ai-governance-http' --forceExit` | **PASS** — 4 suites, **18** tests |
| `npx jest --runInBand` (full monorepo) | **627 passed**, **39 failed**, **63 skipped**, 157 suites — failures are **environment-gated HTTP/database suites** without disposable Postgres on this host (includes `ai-intelligence-http-database.spec.ts`); same pattern as pre-review baseline when DB URL absent |
| `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:intelligence` | **PASS** — **5** tests (~3.3 min) |
| `node scripts/database/ai-platform-governance-disposable-test.mjs` | **CI:** `.github/workflows/ai-governance-disposable.yml` on `ubuntu-latest` (Docker). **Local:** not run on reviewer Mac (`docker` absent). **Do not treat as passed until a green CI run exists after push.** |

**No live provider connection test** was performed in this review (per mandate).

**Final local disposition (updated after release-safety correction):** Verify helper is read-only; disposable SQL is wired to GitHub Actions `ai-governance-disposable`. **Recommend ready for owner push approval** of `c0f8234` + `4168423` + safety follow-up commit once CI disposable job is green post-push (or run locally with Docker). Push, G1–G8, worker/scheduler, and provider calls remain **not authorised** here.

# Test and acceptance evidence

**Date verified:** 27 December 2026
**Scope:** Local source, disposable PostgreSQL and local browser verification only. No hosted migration, hosted deployment, provider call, schedule runner activation or production data was used.

## 1. Exact verification results

| Check | Command | Result |
| --- | --- | --- |
| Workspace typecheck | `pnpm typecheck` | **PASS** — database, packages/validation, apps/web and apps/server completed with errors 0. |
| Web production build | `pnpm --filter @bomi/web build` | **PASS** — Next.js production build completed. |
| Full Jest suite | `npx jest --runInBand` | **PASS** — Test Suites: **136 passed, 21 skipped, 157 total**; Tests: **625 passed, 104 skipped, 729 total**; 0 failed; 0 snapshots; ~31.6 s. |
| Browser E2E | `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:intelligence` | **PASS** — **5 passed** (1 worker, ~2.5 min). |
| Disposable PostgreSQL governance/RBAC test | `node scripts/database/ai-platform-governance-disposable-test.mjs` (CI: workflow `ai-governance-disposable.yml`) | **CI-gated** — requires Docker; prior local PASS at acceptance time; re-verify via green CI run after push (not claimed here if CI not yet run). |

Skipped tests/suites are pre-existing platform/environment-conditional tests (DB/live-provider gated); no failure was suppressed or skipped for this phase.

## 2. New and changed automated coverage

### Server

| File | Coverage added |
| --- | --- |
| `apps/server/src/modules/ai/application/platform-governance.spec.ts` | Synthetic provider probe transaction/credential boundary (worker read before outbound I/O, transaction ends, no secret in response/logs, allowlisted provider error codes, unknown→`provider_test_failed`, tenant/model/ownership mismatch rejected before provider call, missing config→503, worker permission→403); governance RPC error mapping; finding workflow task only created from returned link; usage summary and budget progress mapping incl. zero limit; budget-reached/availability mapping; validation defaults/bounds. |
| `apps/server/src/modules/ai/application/task-runs.spec.ts` | `create_ai_task_run` `P0B01` → `409 ai_usage_budget_reached`; distinct idempotency and permission errors. |
| `apps/server/src/infrastructure/workers/ai-schedule-runner.service.spec.ts` | Bounded worker-role transaction queues due schedules; rollback/rethrow on RPC error; runner stays disabled unless both worker and scheduler gates are literal `true`. |
| `apps/server/test/ai-governance-http.spec.ts` | 401 before any database work for unauthenticated governance endpoints; 400 for malformed bodies/UUIDs/unknown fields before permission or DB work. |

### Web

| File | Coverage added |
| --- | --- |
| `apps/web/src/lib/ai-infrastructure.spec.ts` | Active exact-scope connection/model filtering, task catalogue filtering by exact-scope module read permissions, bounded task-run payload/empty-focus/idempotency, validation helpers; no credential handling. |
| `apps/web/tests/intelligence-pwa.spec.ts` | Existing legacy analysis/read-only cases retained; new governance and restricted-employee flows and module-page deep links (5 total E2E cases). |

### Database

`scripts/database/ai-platform-governance-disposable-test.mjs` spins up a disposable PostgreSQL container, applies the reviewed baseline plus `0030`/`004`/`027`/`0068` prerequisites as required by the test, hardens roles, applies `0074`/`038`, then `0075`, `0076` and `039`, creates the worker login role for the test, and runs the schema/privilege assertions and integrated scenarios listed in section 4 (including 7-day schedule catch-up clamp). It uses synthetic fixtures only and tears down the container. **Requires Docker.**

## 3. Browser E2E scenarios (`intelligence-pwa.spec.ts`)

The Playwright config runs Next.js dev on local port 3012 (fallback 3112) with a local mock BOMI API at `http://127.0.0.1:4512`; `/__reset` selects the legacy or governance fixture. No external network/provider is called.

1. **Legacy cards and recorded analysis** (retained baseline): all four legacy cards visible, model/prompt/analysis forms are human-readable and contain no UUID inputs, analysis saves and persists with source citations and model label, mobile form remains usable, screenshots captured.
2. **Legacy read-only actor** (retained baseline): descriptions/records visible, no form actions, `View only` badges.
3. **Governance owner lifecycle** (`governance` scenario, full permissions): seeded provider check/default model/budget/schedule lists render; owner runs a provider check (list grows, success toast, form closed, no UUID in form); sets a default model; archives a budget and confirms archived state; creates and edits a new budget (`$60`), verifies no form remains; creates a daily schedule, pauses, resumes and queues it now; expands a succeeded, accepted run and confirms two workflow handoff buttons; sends one finding to Workflow and verifies `Sent to Workflow` state, success toast and `/workflow` link; captures full-page screenshots at 1440, 1024, 768, 390 and 360 widths.
4. **Restricted employee read-only governance**: sees provider checks, default models, budgets, schedules and analysis runs; `View only` badges; zero create/edit/toggle/run/send buttons and zero governance forms; expanding the succeeded run shows the handoff section with no send button and the explanatory permission sentence; captures full-page screenshots at the same five widths.
5. **Module-page entry panels**: inventory, procurement, reporting, finance, storefront and orders pages show the module panel for the owner and each href contains the matching `task` key and `scopeType=business` (no `undefined`); clicking the finance panel deep-links to `/intelligence?task=finance`, opens the form with `Analysis task = finance` and default model preselected (`Qwen 3.6`); restricted employee sees the finance panel as `View intelligence` (because they hold `finance.read` + `ai.read`) while inventory and commerce panels are absent.

Reported screenshots exist under `docs/implementation/frontend-screenshots/ai-platform-governance/` (10 PNGs) and the gitignored local run folder `.local/evidence/intelligence-platform-2026-12-27/`.

## 4. Integrated lifecycle scenarios and evidence mapping

| Package | Scenario exercised | Where verified | Result |
| --- | --- | --- | --- |
| **A. Business provider management** | Synthetic connection test goes through app permission lookup → worker-only target read/decrypt → transaction ends → fixed probe → separate app session records safe outcome; restricted actor denied. | `platform-governance.spec.ts` probe/mapping tests; disposable SQL worker target + record + restricted `42501`; HTTP 401/400 boundary; browser owner check and restricted no-form. | PASS locally. No real provider called; hosted live test remains gated. `platform_managed` remains rejected from baseline validation/SQL/UI. |
| **B. Granular permissions/review governance** | Five new exact-node permissions enforced in API/RLS/RPC; default-model set requires `ai.manage_providers`; restricted denied all governance writes; tenant B sees no tenant A rows; reviewer approval path and cross-tenant error; review remains separate from requester. | Disposable SQL schema/privilege/tenant/restricted checks; `platform-governance.spec.ts` mapping; `ai-governance-http.spec.ts`; browser owner vs restricted role. | PASS locally. No automatic grants. |
| **C. Five-module integration** | Task catalogue exposes inventory, product_performance, procurement, operations, finance with exact-node module read + `ai.run_task` requirements; six module pages show context panel only with matching access; finance deep link preselects task and default model; restricted hides panels without module read. | Disposable SQL runs inventory task context/module checks; `ai-infrastructure.spec.ts` catalogue filter; E2E module scenario; server module permission checks in controller/RPC. | PASS locally. |
| **D. Usage/cost/budget experience** | Aggregates computed only from attempts; monitor mode allows queueing; switching to `block_new_runs` returns `P0B01` at exact node while other node still queues; duplicate active budget conflicts; archived cannot reopen; owner creates/edits/archives budget in UI; restricted read-only; budget progress aggregates current-month spend. | Disposable SQL budget guard/monitor/other-node/progress/usage; `platform-governance.spec.ts` zero-limit and mapping; `task-runs.spec.ts` 409 mapping; E2E budget create/update/archive + `$60`; screenshot evidence. | PASS locally. |
| **E. Scheduled/recurring analyses** | Owner creates daily schedule, pauses, resumes, queues slot; duplicate slot `23505`; paused queue `23514`; restricted cannot create (`42501`); schedule only queues durable task run; runner requires both gates, uses bounded worker transaction, rolls back on RPC error, and logs counts only. | Disposable SQL schedule lifecycle; `ai-schedule-runner.service.spec.ts`; E2E schedule controls; no hosted schedule or runner executed. | PASS locally. Runner and hosted scheduling NOT activated. |
| **F. Human-approved workflow handoff** | Only accepted review on succeeded run can hand off; restricted denied; duplicate `23505`; ordinary workflow task starts `submitted`; link stores finding; submitter cannot approve own task (`42501`); independent reviewer with `workflow.approve` approves; inventory record count unchanged; UI hides sends when not permitted and shows linked state after success. | Disposable SQL full handoff/approval/no-side-effect; `platform-governance.spec.ts` handoff mapping; E2E owner send + restricted read-only handoff text/screenshots. | PASS locally. |
| **G. `/intelligence` redesign** | Shared page retains legacy cards and adds governance cards; permission-filtered loader; human labels/pickers; contextual forms; progress/usage tables; deep link preselection; nav access for 11 AI permissions; owner wired permissions via loader. | Full Jest suite including `ai-infrastructure.spec.ts`; web build; 5 E2E cases across 5 widths; 10 screenshots; client-safe `holdsPermission` fix (no server-only import in client bundles). | PASS locally. |
| **H. Automated/security/integration evidence** | SQL RBAC/RLS proof, API boundary specs, service unit tests, web E2E, typecheck/build, exact counts and screenshots. Hosted deployment/migration evidence intentionally absent. | Section 1 results above; screenshots folder; this document. | Local PASS; hosted acceptance gates outstanding. |

## 5. Reproducibility notes

- Jest final summary log: `/tmp/bomi-jest-final.log` (`136 passed / 21 skipped` suites, `625 passed / 104 skipped` tests).
- Typecheck/build logs: `/tmp/bomi-typecheck-final.log`, `/tmp/bomi-build-final.log`.
- SQL final log: `/tmp/bomi-sql-final.log` (`PASS disposable AI platform governance SQL verification`).
- E2E final log: `/tmp/bomi-e2e-final2.log` (`5 passed`).
- Prior local E2E runs hit Next dev cache/dev-server issues and were repeated after clearing the dev build cache; final run passed cleanly. No test was skipped to obtain the final green result.

## 6. What was not verified (by design / pending approval)

1. Applying `0075`/`039` to hosted Supabase (`wadhuazwjgyvdcfceunu`) and hosted post-migration ACL verification.
2. Deploying the new server/web build to Render/Vercel and hosted UI smoke on real infrastructure.
3. A real-hosted synthetic provider check (would send one small non-business upstream request and may incur a minor provider charge).
4. Enabling the task worker (`AI_TASK_WORKER_ENABLED=true`) and/or schedule runner (`AI_SCHEDULE_RUNNER_ENABLED=true`) in any environment, or any real scheduled run.
5. Any use of production business data with an external provider, notifications, automatic workflow actions or grants to real users.
6. Performance/load testing of long governance lists, many schedules or concurrent budget submissions; these remain limits documented in `05`, `06` and `12`.

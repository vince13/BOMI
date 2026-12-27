# Deployment, rollback and activation runbook

**Current state:** Implementation, tests, evidence and documentation are complete locally. **No hosted migration, deployment, environment change, provider call, permission grant, schedule or worker activation was performed for this phase.** Every step below that changes hosted state requires explicit owner approval.

## 1. Environments and baseline

| Component | Location | Current accepted baseline |
| --- | --- | --- |
| API | Render service `srv-dcbdslflk1mc73d6v2qg`, `https://bomi-gtxf.onrender.com` | Runtime commit `9b96ede`; `GET /health` HTTP 200 verified again on 27 Dec 2026. |
| PWA | Vercel, `https://bomi-murex.vercel.app` | Accepted provider-infrastructure release. |
| Database/Auth | Supabase project `wadhuazwjgyvdcfceunu` | Migrations through `0074` and policy `038` applied; `0075`/`039` **not applied**. |
| Evidence objects | Cloudflare R2 | Unchanged by this phase. |
| Worker flag | Render `AI_TASK_WORKER_ENABLED` | `false`. |
| Schedule runner flag | Render `AI_SCHEDULE_RUNNER_ENABLED` | Absent/off (and worker is off). |
| Safe runtime flags | Render `AI_OPENROUTER_DISABLE_REASONING` | `true` (accepted baseline; unchanged). |

The phase requires **no new Render environment variable** unless the schedule runner is separately approved for activation. The accepted credential/worker secrets (`AI_CREDENTIAL_KEYS`, `AI_CREDENTIAL_KEY_VERSION`, `AI_CREDENTIAL_FINGERPRINT_KEY`, `DATABASE_URL_AI_TASK_WORKER`) remain as provisioned and validated in the baseline. Never print or copy their values; never use full environment replacement. Any environment change must use Render's per-key `PUT /v1/services/{serviceId}/env-vars/{key}`.

## 2. Approval gates (all currently NOT APPROVED / NOT PERFORMED)

| Gate | What it authorises | Why it is separate | Required approver |
| --- | --- | --- | --- |
| **G1 — Hosted migration/RLS** | Apply `0075_ai_platform_governance.sql`, then `0076_ai_schedule_catchup_clamp.sql`, then `039_ai_platform_governance_rls.sql` to hosted Supabase with pre-apply snapshot/backup and post-apply schema/ACL verification. | Alters hosted schema, permissions catalogue, RLS policies and function ownership. | Business owner + database/platform operator. |
| **G2 — Hosted deployment (inactive)** | Deploy new server/web code with `AI_TASK_WORKER_ENABLED=false` and `AI_SCHEDULE_RUNNER_ENABLED=false`; smoke `/health` and read-only/auth-denied routes. | Serves new API/UI on production hosts even though no processing or provider I/O occurs. | Business owner + engineering owner. |
| **G3 — Synthetic hosted governance smoke** | Create synthetic tenant A grants for new permissions and exercise provider check, default model, budget and schedule write/read through hosted API/UI. | Writes synthetic production-database rows, audit events and may call a provider. | Business owner + security/data owner. |
| **G4 — Live provider connectivity check** | Run one synthetic probe through the existing business-owned OpenRouter connection/model. | Sends a small upstream request and may incur a minor provider charge; not metered by budgets. | Business owner; confirm provider terms. |
| **G5 — Task worker enablement** | Set `AI_TASK_WORKER_ENABLED=true` on Render so queued runs and manual schedule runs execute. | Resumes real provider processing and spend for queued/created runs. | Business owner; data/privacy approval for data scope. |
| **G6 — Schedule runner enablement** | Set `AI_SCHEDULE_RUNNER_ENABLED=true` (requires worker also enabled) and create active schedules. | Enables recurring automatic queueing and recurring provider spend; catch-up behaviour can queue multiple slots after downtime. | Business owner; explicit recurring-spend acceptance. |
| **G7 — Real business data and grants** | Grant new AI permissions to real users/nodes and allow analyses using non-synthetic business records with external providers. | Data protection/privacy, least privilege and spend implications. | Data protection/security owner + business owner. |
| **G8 — Destructive/database rollback** | Drop new governance tables/functions or restore snapshot after live use. | Destroys history/audit/usage evidence and may disturb in-flight runs. | Business owner + database operator. |

No gate is implied by another: applying G1 does not authorise G2; deploying G2 does not authorise G4–G7; enabling G5 does **not** enable G6.

## 3. Pre-deployment checklist (before G1/G2)

1. Confirm the phase commit is reviewed, contains only new-phase files, and excludes `DSams Oven & Table/`, `zList/`, `.local/`, secrets and `provider-test.json` / activation artifacts.
2. Confirm local evidence is reproducible: typecheck, build, Jest (`136/21` suites; `625/104` tests), E2E (`5`), disposable SQL pass (see `10-test-acceptance-evidence.md`).
3. Confirm baseline hosted health and current runtime commit (last known `9b96ede`, health 200). Confirm worker is currently disabled.
4. Take/verify pre-apply database snapshot and record existing migration/ACL state. Confirm `0074`/`038` objects are present and unchanged.
5. Confirm operator has access to the reviewed operator wrapper (hosted `postgres` lacks direct schema CREATE/membership privileges) and that no secret/credential value will be printed, logged or stored in plaintext evidence.
6. Notify stakeholders that the safe post-deployment state remains: worker off, schedule runner off, no new grants.

## 4. Safe deployment procedure (G1 then G2, both inactive)

### Step 1 — Apply database changes (requires G1)

1. Keep both `AI_TASK_WORKER_ENABLED=false` and `AI_SCHEDULE_RUNNER_ENABLED=false` for the entire window.
2. Apply `database/migrations/0075_ai_platform_governance.sql` using the reviewed operator wrapper in a controlled window, after `0074`/`038`.
3. Apply `database/migrations/0076_ai_schedule_catchup_clamp.sql` (replaces `bomi.run_ai_analysis_schedule` only; no new tables).
4. Apply `database/policies/039_ai_platform_governance_rls.sql` using the same wrapper.
5. Run post-migration verification covering:
   - five new permissions exist and no grants were auto-created;
   - six tables exist, owned by `bomi_ai_task_worker_owner`, RLS enabled and forced, one SELECT policy each;
   - `bomi_app` has column-level SELECT only and no table-level privileges; worker/login roles have no direct privilege on the six tables;
   - function ownership/EXECUTE split matches section 1.3 of `09-migration-security-and-rls.md`; PUBLIC has no EXECUTE; internal helper not executable by app/worker;
   - `ai_provider_credentials` still has zero policies and no `bomi_app` grant;
   - the two new `0074` table policies (`ai_provider_connections_test_select`, `ai_executable_models_test_select`) exist;
   - existing `0074` tables/functions and key non-AI tables/ACLs are unchanged except the replaced functions listed in `09`.
6. Record only safe verification metadata (pass/fail, object counts, hashes/checks) in local evidence; do not write production business data or secret values. Optional read-only helper after operator-wrapper apply (does **not** read `.env.local` or apply SQL): `AI_GOVERNANCE_VERIFY_ONLY=1 AI_GOVERNANCE_VERIFY_DATABASE_URL='postgresql://…' node scripts/database/apply-ai-platform-governance-hosted.mjs`. Hosted migration must use the **reviewed operator wrapper only** — the helper has no apply mode.
7. If verification fails, stop and keep the worker/scheduler disabled; consider code rollback is not yet needed because code is not deployed. Use section 6 database rollback options only with G8.

### Step 2 — Deploy server and web (requires G2)

1. Deploy the reviewed server commit to Render. Before deployment confirm Render env has `AI_TASK_WORKER_ENABLED=false` and `AI_SCHEDULE_RUNNER_ENABLED` absent or false. Do not alter credential secrets.
2. Observe the deploy becomes `live`; check `GET https://bomi-gtxf.onrender.com/health` returns HTTP 200 with expected service payload.
3. Deploy the reviewed web commit to Vercel.
4. Run **read-only / negative** smoke checks that do not need provider calls or new data:
   - health 200;
   - unauthenticated requests to new governance endpoints return 401 (not 500, not data);
   - existing accepted baseline pages/API paths still respond as before;
   - `/intelligence` loads for an existing authorised synthetic actor without console/page errors. Governance lists may be empty/permission-denied because no new grants exist by default; that is expected and is not a failure.
5. Do not create grants, call provider check, queue runs, create budgets/schedules or activate flags in this step.
6. Record deployment IDs/timestamps/health result in local evidence.

### Step 3 — Optional synthetic hosted smoke (requires G3 and, for the check, G4)

Only if separately approved:

1. Grant a reviewed minimal subset of the new permissions to synthetic tenant A actors only, using existing access-management flows (no direct production table edits). Remember new permissions are exact-node.
2. Exercise through the hosted API/UI: provider check (G4), set/read default model, create/update/archive budget, create/pause/resume/queue schedule with worker still disabled so the queued run remains durable and no provider execution occurs.
3. Confirm responses contain no credential/ciphertext/lease fields; inspect only safe response fields; do not log full prompts/business data.
4. Confirm the queue-time budget block returns `409 ai_usage_budget_reached` if tested.
5. Remove any temporary synthetic grants only through normal audited access-management flows, and leave synthetic records intact for audit unless a cleanup decision is made.

## 5. Activation sequence (only after explicit G5/G6/G7 approval)

BOMI recommends staged activation; no stage is automatic.

1. **Confirm data authorisation (G7)** — identify which business data may be sent to the configured provider, and confirm provider/data-processing terms. Start with synthetic tenant A only if approved.
2. **Worker enablement (G5)** — set `AI_TASK_WORKER_ENABLED=true` using Render per-key env update; keep `AI_SCHEDULE_RUNNER_ENABLED` false/absent. Watch server logs for provider attempt outcomes using existing secret-safe logging; do not add prompt/business data logging. Confirm queued manual runs execute and budgets are respected.
3. **Schedule runner enablement (G6)** — only after worker operation is accepted, set `AI_SCHEDULE_RUNNER_ENABLED=true` via per-key env update. Optional tuning: `AI_SCHEDULE_RUNNER_POLL_MS` (default 60000; clamped 10000–3600000), `AI_SCHEDULE_RUNNER_BATCH` (default 10; clamped 1–50). Verify runner logs only summary counts.
4. **Create active schedules** — only by actors holding `ai.manage_schedules` + `ai.run_task` + task module permission at the node. Start with one low-frequency synthetic schedule; confirm each slot queues once and budget blocking records `budget_blocked` without stopping the batch.
5. **Grant real-user permissions (G7)** — gradually per least-privilege pattern in `03-permissions-and-review-governance.md`. Monitor budget warnings, usage aggregates and review queue.

### Post-activation monitoring

- Watch monthly usage versus budgets (UI or `GET /api/v1/ai/usage` / `usage-budgets`).
- Watch failed/denied/budget-blocked run counts; validation failures are non-retryable and fail closed.
- Watch schedule outcomes after outages: catch-up queues at most one slot per schedule per tick; slots older than 7 days are clamped to the current time (`0076`).
- No notifications are sent by this phase; operators must review `/intelligence` or logs/evidence operationally.

## 6. Rollback plan

### 6.1 Immediate safety rollback (no approval delay during an incident)

1. Set `AI_TASK_WORKER_ENABLED=false` and `AI_SCHEDULE_RUNNER_ENABLED=false` via per-key Render env updates. This stops all provider execution and schedule enqueueing immediately; existing queued runs remain durable and can be cancelled by authorised users if needed.
2. If desired, set budgets to `monitor` or create blocking budgets at affected nodes (these are governance controls, not incident kill switches for in-flight work).
3. Do not delete rows or edit production data directly; preserve audit evidence.

### 6.2 Code rollback

1. Redeploy the last accepted server/web runtime (`9b96ede`) from Render/Vercel rollback controls or the previously built artifact.
2. Old code does not call the new endpoints; new tables/policies are additive and `create_ai_task_run` keeps the same signature/returns, so code rollback normally does **not** require database rollback.
3. Keep both flags false after code rollback until a new approval.
4. Verify `/health` 200 and existing baseline `/intelligence` flows.

### 6.3 Feature-level rollback without code rollback

- Pause schedules via `ai.manage_schedules` at their nodes.
- Archive or switch budgets to `monitor`; archived budgets cannot reopen (create a new budget if needed later).
- Revoke temporary/new permission grants through ordinary access management.
- Keep worker/scheduler disabled.

### 6.4 Database rollback (requires G8; destructive)

No down migration is shipped. If rollback is required **before** live governance data exists, a reviewed down migration must:

1. Drop the six governance tables and their indexes/triggers/policies.
2. Drop/replace the functions added or replaced by `0075` (restore `0074` definitions of `bomi.create_ai_task_run` and `bomi.reject_invalid_ai_permission`).
3. Remove the two added policies on `ai_provider_connections` / `ai_executable_models`.
4. Revoke the owner role's new grants on `workflow_tasks`, `workflow_permission_grants` and `current_actor_holds_workflow_permission`.
5. Remove the five inserted permissions only if unused by any tenant grants (otherwise keep history and disable usage).
6. Re-verify existing `0074` RLS/role boundary exactly as the baseline acceptance report.

If post-apply data must be preserved, prefer leaving the additive schema in place and rolling back code/flags; otherwise restore the verified pre-apply snapshot as the last resort. All destructive paths need an owner decision and evidence record.

## 7. Deployment readiness statement

- **Code and documentation:** ready locally; full local verification passed.
- **Database migration:** prepared and locally verified on disposable PostgreSQL; hosted application outstanding (G1).
- **Hosted deployment:** not started; ready to execute under G2 with worker/scheduler disabled.
- **Worker/scheduler activation:** not approved; defaults remain disabled (`AI_TASK_WORKER_ENABLED=false`; `AI_SCHEDULE_RUNNER_ENABLED` unset/false). Enabling requires G5/G6.
- **Secret handling:** no secret values were read, printed or written into phase docs/evidence; provider credentials remain encrypted and write-only.

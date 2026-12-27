# BOMI — Provider-independent AI infrastructure hosted activation and acceptance report

**Date:** 27 December 2026
**Status:** Controlled hosted activation **accepted** on synthetic tenant A; final production worker state **disabled**
**Scope:** Hosted deployment, database migration/security verification, one controlled business-owned provider connection, five business analysis tasks, human review, permission boundaries, reliability checks and secret-handling verification
**Environments:** API `https://bomi-gtxf.onrender.com` · PWA `https://bomi-murex.vercel.app` · Supabase PostgreSQL/Auth project `wadhuazwjgyvdcfceunu` · Cloudflare R2
**Evidence directory:** `.local/ai-activation/` (gitignored; contains no plaintext provider credentials in report/evidence files)

## Acceptance summary

| Area                                   | Result                                                                                                                                             | Key evidence                                                                                                            |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Hosted deployment                      | **PASS** — latest commit live, health 200                                                                                                          | `render-final-disable-deploy.json`, `render-citation-fix-deploy-live.json`                                              |
| Database migration + RLS/role boundary | **PASS** — migration `0074`, policy `038`, forced RLS, worker-only RPC boundary                                                                    | `hosted-db-verification.json`, `hosted-db-principal-boundary-evidence.json`, `role-provisioning-evidence.json`          |
| Provider connection + executable model | **PASS** — one active business-owned OpenRouter connection and 6,000-token model; credential fields never exposed                                  | `hosted-provider-model-upgrade.json`, `hosted-final-api-secret-scan.json`                                               |
| Five business use cases                | **PASS** — inventory, product performance, procurement, operations and finance succeeded with cited, schema-valid outputs                          | `run-inventory.json`, `run-product_performance.json`, `run-procurement.json`, `run-operations.json`, `run-finance.json` |
| Human review and provenance            | **PASS** — independent reviewer recorded `accepted_with_changes`; provenance became `human_reviewed_ai`; operational tables unchanged              | `hosted-review-permissions-evidence.json`                                                                               |
| Permission boundaries                  | **PASS** — authorization denied requester review, reviewer queue/model/cancel, anonymous access and cross-node/unknown runs                        | `hosted-review-permissions-evidence.json`                                                                               |
| Reliability                            | **PASS** — idempotent replay, conflict rejection, worker-disabled queue durability, queued cancellation and no provider attempt after cancellation | `hosted-idempotency-evidence.json`, `hosted-final-disabled-cancel-evidence.json`, `hosted-worker-disabled-queue.json`   |
| Secret handling                        | **PASS** — no secret values or forbidden credential/lease fields in hosted API responses or scanned Render logs                                    | `hosted-final-api-secret-scan.json`, `render-*-window-log-secret-scan.json`                                             |
| Hosted UI                              | **PASS** — populated `/intelligence` verified for requester and reviewer without page or console errors                                            | `hosted-intelligence-final-ui.json`, `hosted-intelligence-ui-baseline.json`                                             |

**Final runtime state:** `AI_TASK_WORKER_ENABLED=false`, `AI_OPENROUTER_DISABLE_REASONING=true`; runtime release commit `9b96edea63a8b4afe9c7bc7c52e2b847c290e728`; worker-disabled runtime deploy `dep-dcobrluc6qcc73fn8jdg` live at `2026-12-27T07:28:01.662098Z`. Documentation-only report commits after the runtime release auto-deploy without changing runtime code or environment flags.

---

## A. Deployment provenance and release state

### Approved source commits

| Commit                                     | Summary                                                                                                                                                                         | Hosted deployment                                                                                                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `4b88a75ab06aa71f7c3e61add13384a7d5f25977` | `feat(intelligence): add provider-independent AI task infrastructure` — 39 files, 17,894 insertions; implementation, tests, migration `0074`, RLS policy `038`, activation docs | Baseline infrastructure commit                                                                                                                                      |
| `272c45ebfa0851548c7586c69121e52a572c7806` | `fix(server): copy pnpm patches before frozen install` — Render Docker build fix                                                                                                | Live deploy `dep-dcoakmmk1f9s73b4ut3g`                                                                                                                              |
| `0d6daa6b161e382d5044cf7629383a4cc69de603` | `fix(ai): allow disabling OpenRouter reasoning for structured tasks` — opt-in `AI_OPENROUTER_DISABLE_REASONING=true`; provider gateway test                                     | Live deploys `dep-dcob7muq1p3s73csj5kg`, then controlled-window `dep-dcob894ipgvc73etc8bg` at `2026-12-27T06:46:41.16272Z`                                          |
| `32d6a9a0b434cbcee157fc17fc5f702a29d9fcd8` | `fix(ai): raise task output token budget for detailed cited outputs` — task output budgets raised to 6,000 tokens; catalogue regression test                                    | Live deploy `dep-dcobms5ckfvc739rjsvg` at `2026-12-27T07:17:58.342284Z`                                                                                             |
| `9b96edea63a8b4afe9c7bc7c52e2b847c290e728` | `fix(ai): allow up to 50 supplied citations per output statement` — validation cap raised from 10 to 50; schema tests                                                           | Live deploy `dep-dcobp10m7kps73989k2g` at `2026-12-27T07:22:33.819683Z`; worker-disabled runtime deploy `dep-dcobrluc6qcc73fn8jdg` at `2026-12-27T07:28:01.662098Z` |

All commits were pushed to `origin/main`. `DSams Oven & Table/` and `zList/` were left untouched and excluded from every commit; no unrelated source or schema changes were made.

### Final hosted configuration and health

- Render service: `srv-dcbdslflk1mc73d6v2qg` (workspace owner `tea-dcbdn8rrjlhs73ct14g0`).
- Worker-disabled runtime release deploy: `dep-dcobrluc6qcc73fn8jdg`, status `live`, commit `9b96edea63a8b4afe9c7bc7c52e2b847c290e728`, finished `2026-12-27T07:28:01.662098Z`. This is the last runtime code commit; later documentation-only commits auto-deploy without changing application code or flags.
- Final flags verified by per-key Render API: `AI_TASK_WORKER_ENABLED=false`, `AI_OPENROUTER_DISABLE_REASONING=true`.
- Health endpoint `GET https://bomi-gtxf.onrender.com/health`: HTTP 200, `{"status":"ok","service":"bomi-server","packageId":"BOMI-IMPL-001"}`.
- Existing environment variables were never replaced; all changes used per-key `PUT /v1/services/{serviceId}/env-vars/{key}`. Secret environment values were never logged or written to evidence.

## B. Hosted database migration, RLS and principal boundary

Migration `database/migrations/0074_ai_provider_infrastructure.sql` and RLS policy `database/policies/038_ai_provider_infrastructure_rls.sql` were applied through the reviewed operator wrapper because the hosted `postgres` principal lacks direct schema creation/membership privileges. Post-migration verification confirmed the intended final schema, ACLs and grants are present.

| Verification                    | Observed result                                                                                                                                                                                                                                                                                                                    |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Seven AI tables                 | All owned by `bomi_ai_task_worker_owner`; `relrowsecurity=true` and `relforcerowsecurity=true` on `ai_provider_connections`, `ai_provider_credentials`, `ai_executable_models`, `ai_task_runs`, `ai_task_run_attempts`, `ai_task_run_citations`, `ai_task_run_reviews`                                                             |
| RLS policies                    | Six safe metadata tables have SELECT-only policies for `bomi_app`; `ai_provider_credentials` has **0** policies, is deny-all, and has no `bomi_app` grant                                                                                                                                                                          |
| Application grants              | No table-level grants to `bomi_app`; column-level SELECT on `ai_task_runs` excludes `lease_owner`, `lease_token`, `lease_expires_at`                                                                                                                                                                                               |
| Write boundary                  | Trigger function `bomi.require_ai_infrastructure_function()` only permits writes from `bomi_ai_task_worker_owner`; no caller-settable GUC bypass                                                                                                                                                                                   |
| Roles                           | `bomi_ai_task_worker` (NOLOGIN, no superuser/bypassrls/createdb/createrole), `bomi_ai_task_worker_owner` (NOLOGIN, requires bypassrls for owner functions), `bomi_app` unchanged; operator-provisioned `bomi_ai_task_worker_login` has login, no superuser/bypassrls/createdb/createrole, membership only in `bomi_ai_task_worker` |
| Permissions                     | `ai.manage_providers` (`11111111-1111-4111-8111-111111111199`) and `ai.run_task` (`11111111-1111-4111-8111-111111111200`) created; no automatic tenant/scope grant created by migration                                                                                                                                            |
| Function boundary               | App RPCs executable by `bomi_app` only; worker/lease RPCs executable by `bomi_ai_task_worker` only; PUBLIC execute revoked                                                                                                                                                                                                         |
| Hosted principal boundary probe | Worker login cannot select `ai_task_runs` or `ai_provider_credentials` directly (42501) and cannot call app RPC `create_ai_task_run` (42501), but can call `claim_ai_task_run`; app login cannot call `claim_ai_task_run`, cannot select credentials, and cannot select lease columns (42501)                                      |

Evidence: `.local/ai-activation/hosted-db-verification.json`, `.local/ai-activation/hosted-db-principal-boundary-evidence.json`, `.local/ai-activation/role-provisioning-evidence.json`, `.local/ai-activation/pre-0074-snapshot.json`.

## C. Provider connection, executable model and credential handling

### Controlled provider configuration

- One active **business-owned** OpenRouter connection: `a2287ede-679b-4b0d-886c-f2548fcae165` (“Synthetic acceptance provider connection (6k output)”), scope `business` / `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`.
- Endpoint: `https://openrouter.ai/api/v1`; model: `qwen/qwen3.6-35b-a3b`; model allowlist contains only the configured model.
- One active executable model: `c1703c09-e75a-445c-aafe-86d2cd9256d9` (“Synthetic acceptance executable model (6k output)”), capabilities `structured_output`, `analysis`, `citations`; context window `262144`; max output `6000`; configured price `$0.05` input / `$0.70` output per million tokens.
- The earlier synthetic connection `9baa1e5d-3bfa-46bc-8877-3076d74ae12c` and model `e0326826-98ce-4711-90b6-cd1a32347a29` (2,400-token budget) were superseded; the old connection was revoked via API, the old model is `archived`, and the replacement is the sole active business connection/model. Historical rows remain for audit.
- `platform_managed` remains unsupported/rejected by validation, SQL and web helpers. No paid infrastructure or additional provider was created.

### Credential handling and provider diagnostics

- Provider credentials remain write-only; `apiKey`, ciphertext, IV, tag, fingerprint and encryption keys are never returned by any provider/model/run endpoint. Evidence confirms connection/model lists and API responses contain only safe metadata.
- Dedicated Render secrets (`AI_CREDENTIAL_KEYS`, `AI_CREDENTIAL_KEY_VERSION`, `AI_CREDENTIAL_FINGERPRINT_KEY`, `DATABASE_URL_AI_TASK_WORKER`) were provisioned and validated for shape without exposing values (`.local/ai-activation/credential-files-validation.json`).
- OpenRouter model metadata confirmed context 262,144 tokens, max completion 65,536 tokens, and reasoning default-enabled (`reasoning.mandatory=false`, `reasoning.default_enabled=true`). With `reasoning: { enabled: false }` supplied by the opt-in flag, direct probes returned parseable JSON with reasoning tokens 0.

Evidence: `.local/ai-activation/hosted-provider-model-upgrade.json`, `.local/ai-activation/hosted-provider-activation.json`, `.local/ai-activation/provider-model-metadata.json`, `.local/ai-activation/provider-reasoning-probe.json`, `.local/ai-activation/provider-direct-diagnostic.json`.

## D. Controlled end-to-end business use cases

All acceptance runs used **synthetic tenant A** only:

- Tenant `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`; business `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`; legal entity `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac`.
- Synthetic actors: requester `00000000-0000-4000-8000-000000000001`, reviewer `4f89a4b3-bb8b-457c-92dd-d8b11d8fb343`, admin `55555555-5555-4555-8555-555555555555`.
- Synthetic fixtures were seeded through application APIs (not production data): inventory item/locations/movements/count, procurement supplier/requisition/order/receipt/invoice match, finance accounts/invoice/payment, operational exceptions, and commerce product/variant/price/orders/order lines. No confidential production business data was sent to the external provider.

### Final five-task results (current active model `c1703c09-e75a-445c-aafe-86d2cd9256d9`)

| Task                  | Run ID                                 | Status / attempt | Provenance          | Citations / source kinds              | Output checks                                                                                                           | Input / output / total tokens | Estimated cost (USD) | Provider-reported cost (USD) |
| --------------------- | -------------------------------------- | ---------------- | ------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------- | -------------------- | ---------------------------- |
| `inventory`           | `6e84d40f-ed48-4dfe-9f0e-6d8ca4783e67` | succeeded / 1    | `ai_generated`      | 7 / 4                                 | 6 observations, 2 inferences, 2 recommendations; all statements cited; all recommendations `requiresHumanApproval=true` | 1674 / 1587 / 3261            | 0.0011946            | 0.00081459                   |
| `product_performance` | `211efc0c-b17b-41bd-8f09-721bebc84e4c` | succeeded / 1    | `human_reviewed_ai` | 19 / 5                                | 6 observations, 2 inferences, 2 recommendations; all statements cited; all recommendations require approval             | 4437 / 2559 / 6996            | 0.00201315           | 0.00141777                   |
| `procurement`         | `68f52a9a-d2e1-4ea8-9ec0-f7de5b6cbfb5` | succeeded / 1    | `ai_generated`      | 7 / 5                                 | 6 observations, 2 inferences, 2 recommendations; all statements cited; all recommendations require approval             | 1592 / 1754 / 3346            | 0.0013074            | 0.00172026                   |
| `operations`          | `c9af3ba0-3ae2-41ce-89ca-2fbcdd8b603a` | succeeded / 1    | `ai_generated`      | 2 / 1                                 | 2 observations, 3 inferences, 3 recommendations; all statements cited; all recommendations require approval             | 744 / 1174 / 1918             | 0.000859             | 0.00057294                   |
| `finance`             | `a58f1f2d-d044-4953-b21a-c6044e236814` | succeeded / 1    | `ai_generated`      | 4 / 3                                 | 5 observations, 2 inferences, 2 recommendations; all statements cited; all recommendations require approval             | 945 / 1775 / 2720             | 0.00128975           | 0.00085545                   |
| **Total**             | —                                      | 5/5 succeeded    | —                   | 39 citation rows across all 5 modules | —                                                                                                                       | **9,392 / 8,849 / 18,241**    | **0.0066639**        | **0.00538101**               |

Each output was validated strictly against the structured output contract: exact top-level keys, required observations/inferences/recommendations/assumptions/uncertainty/limitations, every statement citing at least one supplied `citationId`, no unknown citations, and every recommendation carrying `requiresHumanApproval: true`. Each provider attempt returned a provider request ID and captured bounded usage/cost; no API response or evidence file contained credential or lease fields.

Evidence per task: `.local/ai-activation/run-inventory.json`, `run-product_performance.json`, `run-procurement.json`, `run-operations.json`, `run-finance.json`; copies under `.local/ai-activation/runs/`; full database summary in `.local/ai-activation/final-task-runs-summary.json`.

## E. Defects encountered, root causes, fixes and verification

The controlled window intentionally exercised failure handling; failed runs were retained as evidence rather than deleted or silently retried.

| Run                                    | Task                  | Failure code                | Root cause and diagnosis                                                                                                                                                                                                        | Remediation and verification                                                                                                                                                                                                                                                            |
| -------------------------------------- | --------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `77367d35-801d-4234-9e4a-fefb28c686ab` | `inventory`           | `provider_response_invalid` | OpenRouter `qwen/qwen3.6-35b-a3b` reasoning-default spent the output budget on hidden reasoning and returned invalid/empty structured content                                                                                   | Commit `0d6daa6` added opt-in `AI_OPENROUTER_DISABLE_REASONING`; when literal `true`, gateway sends `reasoning: { enabled: false }`. Verified provider gateway 8/8, AI module 63/63, server typecheck, Prettier/ESLint; deploy live; direct probe returned JSON with reasoning_tokens 0 |
| `a0c148b2-71eb-47a1-8622-d3a724357d70` | `procurement`         | `output_schema_invalid`     | Stochastic model output shape violation; direct reproduction with identical supplied context/prompt produced schema-valid output (`.local/ai-activation/procurement-schema-diagnostic.json`)                                    | No platform defect; strict validation failed closed with recorded usage/cost (non-retryable, no auto-retry). Fresh controlled run `68f52a9a…` succeeded                                                                                                                                 |
| `6821eb11-2b31-4a71-9a17-ab96154d9283` | `product_performance` | `output_not_json`           | Output truncated at the configured `maxOutputTokens=2400` limit; diagnostic showed provider HTTP 200, `finish_reason=length`, 2,400 output tokens, incomplete JSON (`.local/ai-activation/product-performance-diagnostic.json`) | Commit `32d6a9a` raised all task budgets to 6,000 tokens with regression test; new executable model `c1703c09…` created at 6,000 tokens on replacement connection; old connection revoked/model archived; tests/typecheck/format/lint passed; deploy live                               |
| `6fff4697-f9f6-4692-95a5-4fb3d9e97397` | `product_performance` | `output_schema_invalid`     | Model produced a single observation citing 16 supplied IDs; validation capped each statement at 10 citation IDs (`array_length_out_of_range` in `.local/ai-activation/product-performance-schema-diagnostic.json`)              | Commit `9b96ede` raised per-statement citation cap to 50 with schema regression tests (accepts 50, rejects 51); validation + AI tests 73/73, package typechecks, Prettier/ESLint passed; deploy live; rerun `211efc0c…` succeeded with 19 citations                                     |

Earlier successful runs under the previously deployed model (`7172ede7…` inventory, `8beb3124…` finance, `aaccfcc2…` operations) also confirmed gateway execution after the reasoning fix before the final five-task rerun was performed on the upgraded model. The full database summary records 13 total synthetic runs: 8 succeeded, 4 failed (retained diagnostics above), 1 cancelled (final disabled-worker check).

## F. Human review, provenance and permission boundaries

Checks were run against reviewed `product_performance` run `211efc0c-b17b-41bd-8f09-721bebc84e4c` (`.local/ai-activation/hosted-review-permissions-evidence.json`):

| Check                                              | Observed result                                                                                                                                                     |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pre-review state                                   | `status=succeeded`, `provenance=ai_generated`, `review=null`, 19 citations, output present                                                                          |
| Unauthenticated detail read                        | HTTP 401; response body did not include the run ID or run data                                                                                                      |
| Requester attempts to record review                | HTTP 403 `permission_denied` (requester needs `ai.review_output`)                                                                                                   |
| Reviewer reads run                                 | HTTP 200; provenance `ai_generated` before review                                                                                                                   |
| Reviewer queues a task                             | HTTP 403 `permission_denied` (no `ai.run_task`)                                                                                                                     |
| Reviewer creates an executable model               | HTTP 403 `permission_denied` (no `ai.manage_providers`)                                                                                                             |
| Reviewer cancels a run                             | HTTP 403 `permission_denied`                                                                                                                                        |
| Unknown/cross-tenant run ID lookup                 | HTTP 404 `ai_task_not_found` without existence disclosure                                                                                                           |
| Provider connection lists (requester and reviewer) | HTTP 200; no provider API key or credential/secret fields in either response                                                                                        |
| Independent reviewer records decision              | HTTP 201 `{ok:true,id}`; review `a6bc2e5d-ba52-4def-af7e-064d6874f3a5`, decision `accepted_with_changes`, conclusion stored and matched                             |
| Post-review state                                  | `status=succeeded`, `provenance=human_reviewed_ai`, reviewer ID matches synthetic reviewer, output byte-for-byte unchanged, attempt/usage/citation counts unchanged |
| Duplicate review attempt                           | HTTP 409 `ai_task_already_reviewed`; first review preserved                                                                                                         |
| Cancelling terminal succeeded run                  | HTTP 201 `{ok:true,status:"succeeded"}` safe no-op                                                                                                                  |
| Operational side effects                           | 20 operational tables (inventory, procurement, finance, operational exceptions, commerce) digested before/after: **0 changed**                                      |

Reviews remain advisory-only provenance (`human_reviewed_ai`) and do not convert AI output into a human-entered operational record or apply any inventory/procurement/finance/commerce change.

## G. Reliability, worker-disabled behaviour, cancellation and secret scans

### Idempotency and conflict handling

`.local/ai-activation/hosted-idempotency-evidence.json`:

- Exact replay of `product_performance` request with the original idempotency key returned HTTP 201 `{ok:true, created:false, id:<same run>, status:"succeeded"}`.
- Reuse of the same key with a changed parameter (`periodDays=7`) returned HTTP 409 `ai_idempotency_conflict`.
- Database verification found exactly one run row for the key and exactly **one** attempt row; no duplicate execution or provider call occurred.

### Worker-disabled queue durability and queued cancellation

- Earlier disabled-worker run `77367d35-801d-4234-9e4a-fefb28c686ab` remained `queued`, attempt 0, 0 attempt rows across ~427 seconds before later worker enablement (`.local/ai-activation/hosted-worker-disabled-queue.json`).
- After the worker-disabled runtime deploy with `AI_TASK_WORKER_ENABLED=false`, new `inventory` run `bfa079d9-5d4f-456f-844d-347a383b490a` was queued on active model `c1703c09…` and observed at 3.8s, 11.7s and 19.6s: `status=queued`, `attempt=0`, `startedAt=null`, `completedAt=null`, 0 attempt rows, 0 citations, no output (`.local/ai-activation/hosted-final-disabled-cancel-evidence.json`).
- Cancelling the queued run as requester returned HTTP 201 `{ok:true,status:"cancelled"}`; repeating cancel returned the same idempotent no-op.
- After 2.7s and 11.6s post-cancel, the run remained `cancelled` with error code `cancelled`, attempt 0, 0 attempt rows, 0 citations, null tokens/cost, no output; database checks confirmed `cancel_requested_by` requester, `completed_at` set, and no provider attempt or cost.
- Cancellation while running, lease-loss fencing and retry classification are covered by executor specs (`task-run-executor.spec.ts`, including 19 executor tests) and disposable PostgreSQL contract tests; no live provider failure was injected solely to force a running cancellation.

### Secret handling, API and log scans

- **Final API scan** (`.local/ai-activation/hosted-final-api-secret-scan.json`): 15 hosted API endpoints/lists/details checked for requester and reviewer — all HTTP 200, scanned against 5 configured secret values, no secret value and no forbidden field (`apiKey`, `ciphertext`, `encryptedApiKey`, `credentialCiphertext`, lease token/owner/expires fields) appeared.
- **Render log scans** (`.local/ai-activation/render-early-window-log-secret-scan.json`, `render-fix-window-log-secret-scan.json`, `render-run-window-log-secret-scan.json`, `render-final-log-secret-scan.json`): four contiguous windows from `2026-12-27T05:45:03Z` through `2026-12-27T07:29:55Z`, covering **2,461 log entries / 1,157,381 bytes**, scanned for 6 secret values — **0 leaks detected**. No raw log content was written to evidence or printed.
- **Hosted UI final smoke** (`.local/ai-activation/hosted-intelligence-final-ui.json`): 19/19 browser checks passed on Vercel `/intelligence` for synthetic requester and reviewer with populated provider/model/task-run lists (2 historical/active connection items, 2 model items, 13 task runs), requester controls present, reviewer view-only with review controls, no page/console errors; screenshots at `.local/ai-activation/screenshots/intelligence-final-synthetic_a_requester.png` and `intelligence-final-synthetic_a_reviewer.png`. Earlier baseline 22/22 checks/screenshots remain in `hosted-intelligence-ui-baseline.json`.

### Code verification summary

- Local implementation verification (from the accepted baseline): full workspace typecheck/lint and Jest suite with 132 suites passed (605 tests passed), web production build, local browser regression, and disposable PostgreSQL security/RPC contract tests.
- Final fix verification: provider gateway 8/8 + AI module 63/63 (`0d6daa6`); AI module 64/64 + server typecheck (`32d6a9a`); validation + AI suites 73/73 + validation/server typecheck + Prettier/ESLint (`9b96ede`).
- All hosted deploys for fixes were observed `live`; final health check HTTP 200.

## H. Residual limitations, final state and acceptance decision

### Residual limitations and operating notes

1. **Synthetic scope only.** Acceptance covers synthetic tenant A records and a single synthetic/business-owned provider configuration. Sending any production business data to an external provider requires separate data/privacy authorization and explicit grants to real actors.
2. **Provider variability.** The configured model can still produce unstrictly shaped JSON at random; validation fails closed, records usage/cost and marks the run failed without automatic retry for non-retryable validation failures (`output_not_json`, `output_schema_invalid`). Successful reruns demonstrate normal operation; callers should expect occasional failed outputs and request a new run rather than assume deterministic model output.
3. **Reasoning flag is provider/model-specific.** `AI_OPENROUTER_DISABLE_REASONING=true` is opt-in and documented only for reasoning-default models where disabling reasoning is accepted; models with mandatory reasoning would reject the request. It is not enabled by default in code.
4. **Worker remains opt-in and currently disabled.** Final hosted state is `AI_TASK_WORKER_ENABLED=false`. Processing resumes only after explicit approved re-enablement; existing queued runs remain durable and no worker polling occurs while disabled.
5. **Migration mechanism.** Hosted `postgres` lacked direct schema/membership privileges, so the reviewed operator wrapper applied migration `0074`/policy `038`; post-migration verification confirms the intended hosted schema, forced RLS, grants and role boundaries.
6. **Synthetic evidence retained.** Synthetic tenant A runs (13 total: 8 succeeded, 4 failed diagnostics, 1 cancelled), provider connections/models (one revoked connection/archived old model kept for history) and grants remain as acceptance evidence; no destructive cleanup was performed. `DSams Oven & Table/` and `zList/` remain untouched.
7. **Advisory-only outputs.** All recommendations require human approval; no autonomous payments, transfers, refunds, stock movements, procurement actions or other operational changes were executed or enabled.

### Acceptance decision

**Controlled hosted activation is accepted** for the five reusable analysis tasks, one business-owned provider/model path, independent human review/provenance, exact-scope permission boundaries, durable worker-disabled queueing/cancellation and secret-safe operation. The service is left in the safe default state with **`AI_TASK_WORKER_ENABLED=false`** and all evidence available under `.local/ai-activation/`.

# BOMI — Provider-independent AI infrastructure activation checklist

**Date:** 26 December 2026
**Status:** Prepared only. Every step below requires separate owner approval before execution.
**Companion report:** `BOMI-AI-PROVIDER-INFRASTRUCTURE-001.md`

## Separate approvals required

Do not proceed with any of the following until explicitly approved for the target environment:

1. Applying database migration `database/migrations/0074_ai_provider_infrastructure.sql` and RLS policy `database/policies/038_ai_provider_infrastructure_rls.sql` to hosted/staging/production databases.
2. Granting `ai.manage_providers` and/or `ai.run_task` to any actor/node.
3. Creating server secrets `AI_CREDENTIAL_KEY` / `AI_CREDENTIAL_KEYS` / `AI_CREDENTIAL_KEY_VERSION` / optional `AI_CREDENTIAL_FINGERPRINT_KEY`, and provisioning the worker database login/URL.
4. Enabling `AI_TASK_WORKER_ENABLED=true`, setting `DATABASE_URL_AI_TASK_WORKER`, or changing deployment configuration.
5. Creating provider accounts, enabling billing, or entering business-owned provider API keys (platform-managed connections are not supported by this implementation).
6. Sending real tenant/business records to an external or private AI provider.
7. Any autonomous operational action based on AI output (not supported by this implementation) or destructive production data changes.
8. Introducing paid infrastructure beyond the existing Render/Vercel/Supabase architecture.

## Pre-activation review checklist

- [ ] Review `packages/validation/src/ai-provider-infrastructure.ts` schemas and the implemented provider catalogue (OpenRouter, Groq, `openai_compatible` only).
- [ ] Review `database/migrations/0074_ai_provider_infrastructure.sql`:
  - permission IDs `…199`/`…200` unused elsewhere;
  - seven tables and constraints;
  - dedicated roles `bomi_ai_task_worker_owner` (NOLOGIN NOINHERIT BYPASSRLS) and `bomi_ai_task_worker` (NOLOGIN NOINHERIT NOBYPASSRLS);
  - owner-role direct-DML guard trigger (no settable GUC bypass) and `require_ai_task_worker_caller()` session-role membership check;
  - SECURITY DEFINER RPCs, fixed `search_path`, lease expiry fencing (`lease_expires_at >= now()`) and grants (app RPCs to `bomi_app`, worker RPCs to `bomi_ai_task_worker` only).
- [ ] Review `database/policies/038_ai_provider_infrastructure_rls.sql`:
  - forced RLS on all seven tables;
  - deny-all credential table (no policy, no `bomi_app` privilege);
  - SELECT-only grants on safe metadata tables, with lease ownership/token/expiry columns excluded from `bomi_app` grants;
  - no DELETE policies;
  - other roles revoked.
- [ ] Confirm the prepared SQL is applied through the normal reviewed migration workflow, not ad hoc from a developer machine. The disposable local test script must never be pointed at a hosted database.
- [ ] Confirm backup/rollback plan for the target database (drop new tables/policies and remove the two new permissions only under an approved rollback).
- [ ] Generate fresh 32-byte encryption keys in the deployment secret store; do not reuse payment or webhook keys.
- [ ] Decide whether any `openai_compatible` private endpoint is allowed, which exact hostnames are allowlisted, and whether `allowPrivateNetwork` is justified. HTTPS with valid certificates is mandatory.
- [ ] Confirm data-protection approval for sending minimised, scope-authorised records (inventory, commerce products/orders without customer contact details, procurement, operations exceptions, finance) for each enabled task.
- [ ] Confirm the worker process/instance plan on Render (or disable the worker and leave runs queued) and whether a separate worker service is desired. No new paid infrastructure is introduced by this code.
- [ ] Confirm who holds `ai.manage_providers`, `ai.run_task` and `ai.review_output` at each node, and that reviewers are distinct from requesters. Note `/intelligence` is visible with any AI workspace permission (`ai.read`, `ai.manage_providers`, `ai.run_task`, `ai.review_output`, `ai.register_model`, `ai.record_analysis`); module task options require the task's read permission at the exact selected node.
- [ ] Review the `openai_compatible` network policy bounds (timeout 1,000–60,000 ms, max response 1,024–2,000,000 bytes) and confirm configured values suit the provider.
- [ ] Provision the optional worker login role only under separate approval (see below).

## Environment variables (server only)

| Variable                               | Required when                      | Notes                                                                                                                                                                                                                                                                                              |
| -------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AI_CREDENTIAL_KEY`                    | Single-key setup                   | 64 hex chars or base64 32 bytes. Encrypts/decrypts key version 1                                                                                                                                                                                                                                   |
| `AI_CREDENTIAL_KEYS`                   | Rotation / multiple versions       | JSON object mapping version to key, e.g. `{"1":"<64 hex or base64>","2":"<64 hex or base64>"}`                                                                                                                                                                                                     |
| `AI_CREDENTIAL_KEY_VERSION`            | Optional with `AI_CREDENTIAL_KEYS` | Active encryption version; defaults to highest configured version                                                                                                                                                                                                                                  |
| `AI_CREDENTIAL_FINGERPRINT_KEY`        | Optional                           | Dedicated 32-byte key for keyed HMAC fingerprints; if unset derived via HMAC from the active credential key                                                                                                                                                                                        |
| `DATABASE_URL_AI_TASK_WORKER`          | To execute queued runs             | Dedicated connection for the operator-provisioned worker login (member of `bomi_ai_task_worker` only). No fallback to app DB URLs                                                                                                                                                                  |
| `AI_TASK_WORKER_ENABLED`               | To execute queued runs             | Only literal `true` starts the polling timer; unset/other keeps worker idle                                                                                                                                                                                                                        |
| `AI_TASK_WORKER_ID`                    | Optional                           | Base worker name; combined with hostname/PID                                                                                                                                                                                                                                                       |
| `AI_TASK_WORKER_POLL_MS`               | Optional                           | Default 2000; clamped 500–60,000                                                                                                                                                                                                                                                                   |
| `AI_TASK_WORKER_BATCH`                 | Optional                           | Default 5; clamped 1–25                                                                                                                                                                                                                                                                            |
| `AI_TASK_WORKER_DB_CONNECT_TIMEOUT_MS` | Optional                           | Default 10000; clamped 1,000–120,000                                                                                                                                                                                                                                                               |
| `AI_TASK_WORKER_DB_QUERY_TIMEOUT_MS`   | Optional                           | Default 30000; clamped 1,000–300,000                                                                                                                                                                                                                                                               |
| `AI_OPENROUTER_DISABLE_REASONING`      | Optional                           | Only literal `true` sends `reasoning: { enabled: false }` on OpenRouter requests. Use for reasoning-default models that exhaust `max_tokens` on hidden reasoning; do not enable for models with mandatory reasoning (the provider rejects the request). Default keeps provider behavior unchanged. |

### Worker database login provisioning (operator step, separate approval)

Migration `0074` creates only the NOLOGIN roles and validates `bomi_ai_task_worker_login` if it already exists; it never creates a login role or stores its password. After approval, an operator provisions a dedicated LOGIN role with NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION, grants it `bomi_ai_task_worker` only (never `bomi_app` or `bomi_ai_task_worker_owner`), sets its password in the deployment secret store, and configures `DATABASE_URL_AI_TASK_WORKER`. The worker additionally asserts these attributes at connection time and executes `SET LOCAL ROLE bomi_ai_task_worker` per transaction. Do not use the app database role for the worker.

For key rotation:

1. Add the new version to `AI_CREDENTIAL_KEYS` while keeping existing versions needed to decrypt stored credentials.
2. Set `AI_CREDENTIAL_KEY_VERSION` to the new version for new writes.
3. Rotate credentials through `POST /api/v1/ai/provider-connections/:id/rotate-credential` (new ciphertext under active version).
4. Rotating credentials re-encrypts with the active version and current AAD binding. Remove old key versions only after confirming no stored active credential references them (ciphertexts bound to an unavailable version fail closed).

Never print/log secrets, `.env.local`, keys or ciphertext. Secret values must be set only in the deployment secret store.

## Suggested activation sequence (after approval)

1. Apply migration `0074` and policy `038` to the approved environment through the reviewed database deployment process.
2. Configure AI credential encryption keys in the server secret store; deploy server code with the worker still disabled. Provision the worker login role and `DATABASE_URL_AI_TASK_WORKER` only when worker activation is approved.
3. Verify `/intelligence` loads existing cards unchanged and shows the new infrastructure section as empty/unavailable where appropriate.
4. Grant `ai.manage_providers` to approved administrators at the intended node(s).
5. Create one provider connection with a test/business-approved key and host allowlist as applicable. Confirm the key is not returned by any GET and does not appear in logs.
6. Create an executable model on that connection with correct capabilities, limits and USD unit prices.
7. Grant `ai.run_task` only where approved. Create a task run on a minimal scope and confirm it queues durably.
8. Enable the worker (`AI_TASK_WORKER_ENABLED=true`) if approved, or verify queued state remains durable while disabled.
9. Confirm output validation, citations, usage/cost display and provenance labels; confirm cancellation, retry, lease expiry fencing and abandoned-attempt accounting behaviour; confirm worker role cannot directly read/write tables and app role cannot call worker RPCs.
10. Have an independent reviewer with `ai.review_output` record a review; confirm the review is labelled human-reviewed AI and does not alter operational records.

## Rollback considerations (requires approval)

- Disabling the worker (`AI_TASK_WORKER_ENABLED` unset) stops new execution without losing queued/running history.
- Revoking connections immediately prevents new execution targets from being used; active runs fail closed on credential/model checks.
- Rotating/removing the AI credential key makes stored credentials undecryptable (fail closed) and should be treated as an incident-level action.
- Removing tables/policies/permissions requires an approved destructive migration and was not prepared here.

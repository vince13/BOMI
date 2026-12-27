# Provider and model guide

## 1. Scope and preserved baseline

This phase builds on the accepted provider-independent infrastructure in `0074` / `038` and documentation `docs/implementation/BOMI-AI-PROVIDER-INFRASTRUCTURE-001.md`. It adds business-facing governance around that infrastructure, not a new provider stack:

- Supported connection families: OpenRouter, Groq and private OpenAI-compatible endpoints through the existing provider gateway.
- Only **business-owned** connections are supported. `platform_managed` connections remain rejected by validation, SQL and web helpers.
- Endpoint SSRF/private-address protections, host allowlists/network settings and write-only encrypted credentials are unchanged.
- `ai_provider_credentials` remains deny-all to `bomi_app`.
- Executable model limits are immutable per `(connection, model_key)`. A capacity upgrade requires creating a new executable model/connection and revoking/archiving the old ones.
- All task output budgets are 6,000 tokens; each output statement may cite up to 50 supplied record ids. These baseline rules are unchanged.

## 2. Business provider management added in this phase

### 2.1 Provider connection checks

Purpose: let an authorised business user verify that an active business-owned connection and active executable model can answer a tiny synthetic request without running a business analysis.

- Permission: `ai.test_providers` at the connection's exact node. `ai.manage_providers`, `ai.run_task`, `ai.review_output` and `ai.read` can list recent test outcomes at a node; only `ai.test_providers` can run/record a check.
- Request: `POST /api/v1/ai/provider-connections/:id/test` with body `{ "modelId": "<uuid>" }`.
- Target: connection must be active in the caller's tenant; model must be active on that connection. The worker-only RPC returns the encrypted credential only to the worker session. The server validates ownership == `business_owned` and target tenant/connection/model match before any network call.
- Probe: fixed synthetic system/user prompt instructing `{"ok":true}`, no business data, `maxOutputTokens` between 16 and 64, temperature 0, 20-second timeout, using the existing gateway and endpoint protections.
- Worker transaction commits before provider I/O; a separate app session records the result.
- Stored/returned data: status (`succeeded`/`failed`), latency milliseconds (0–120000), safe error code, actor, timestamp, connection/model ids/names. **No provider output, prompt, credential, ciphertext or fingerprint is stored or returned.**
- History: `GET /api/v1/ai/provider-connection-tests?scopeType=...&scopeId=...` (optional scope filter), newest first, limit 100.

Safe provider-test error codes include: `provider_credential_missing`, `provider_model_not_allowed`, `provider_adapter_unavailable`, `provider_request_invalid`, `provider_network_error`, `provider_timeout`, `provider_cancelled`, `provider_response_too_large`, `provider_rate_limited`, `provider_unavailable`, `provider_auth_failed`, `provider_request_rejected`, `provider_response_invalid`, `provider_usage_invalid`, `endpoint_invalid`, `endpoint_host_not_allowed`, `endpoint_host_not_allowlisted`, `endpoint_private_address_blocked`, `endpoint_private_network_not_allowed`, `endpoint_resolution_failed`, `endpoint_resolved_address_blocked`, `credential_unavailable`, `provider_test_failed`. Unknown errors map to `provider_test_failed`; raw provider details are not echoed.

Error mapping for the HTTP operation:

| Condition | HTTP / code |
| --- | --- |
| Unauthenticated | `401` |
| Invalid body/UUID, inactive model/connection, non-active target | `400 ai_provider_test_invalid` or validation failure |
| Missing `ai.test_providers` or non-business-owned target | `403 permission_denied` |
| Worker database/login/credential key/decryption unavailable | `503 ai_governance_unavailable` / `ai_provider_test_unavailable` |
| Probe itself fails | Recorded as safe `failed` outcome, response `200` with `{ok:true, id, status:"failed", latencyMs, errorCode}` |

Operator note: a failed check is a recorded diagnostic outcome, not an HTTP failure, unless the test could not be prepared or recorded.

### 2.2 Default model per node

- Table `ai_default_models` stores one optional preferred model per `(tenant, scope_type, scope_id)`.
- Write: `POST /api/v1/ai/default-models` with `{ "modelId": "<uuid>" }`, requires `ai.manage_providers` at the model's exact node. Only an active model on an active connection at that same node can be set.
- Read: `GET /api/v1/ai/default-models` (optional scope filter), readable by `ai.manage_providers`, `ai.run_task`, `ai.review_output` or `ai.read` at the node.
- Effect: the task-run form preselects the node default when it is an active compatible model at that node. It is a convenience only: a person must still queue the run, and the run still checks `ai.run_task`, module permission, model compatibility and budget.
- A missing or inactive default does not block the form; the user can choose another active model.

### 2.3 What remains unchanged in provider management

The baseline provider connection/executable-model APIs remain the only way to create, rotate, revoke or configure connections/models:

- `GET/POST /api/v1/ai/provider-connections`, `POST /api/v1/ai/provider-connections/:id/rotate-credential`, `POST /api/v1/ai/provider-connections/:id/revoke`
- `GET/POST /api/v1/ai/executable-models`
- `GET /api/v1/ai/task-catalogue`

All credential writes remain write-only; responses contain safe metadata only. `apiKey` values must never be logged, pasted into evidence or stored in documentation.

## 3. Operator checklist for hosted readiness

These steps are **not performed by this phase** and require approval.

1. Decide whether to run a synthetic provider check after migration/deploy; only synthetic business-owned tenant A data/requests unless separate production-data approval exists.
2. Confirm credential encryption keys and `DATABASE_URL_AI_TASK_WORKER` are present through existing secret mechanisms; never print values.
3. Keep `AI_TASK_WORKER_ENABLED=false` and `AI_SCHEDULE_RUNNER_ENABLED=false` during migration, deploy and smoke checks.
4. If a provider connectivity check is approved, use an active business-owned connection/model at an exact node with `ai.test_providers`; expect only a safe status/latency/error code in the response.
5. For hosted provider changes, use per-key Render `PUT /v1/services/{serviceId}/env-vars/{key}` only; never full environment replacement.
6. Treat the existing `AI_OPENROUTER_DISABLE_REASONING=true` as opt-in and model-specific for reasoning-default models; it is not a global default in code.

## 4. Limitations and non-goals

- No platform-managed provider or shared BOMI API key is introduced.
- Provider check does not verify business data quality, model output schema compliance or cost; it only verifies basic connectivity/authentication with a synthetic response.
- No automatic model switching or fallback provider on failure.
- No provider-side budget cap; budgets are BOMI run-queue controls. See `05-usage-cost-and-budgets.md`.
- No new model pricing fetch or dynamic price update; configured per-million prices on the executable model are used for estimates.

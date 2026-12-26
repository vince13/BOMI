# BOMI — Provider-independent AI infrastructure

**Date:** 26 December 2026
**Status:** Local implementation verified; prepared migration `0074` and policy `038` **not applied**; no live provider configured or contacted.
**Scope:** Extends the accepted `/intelligence` workspace into a central AI integration and execution service with business-owned BYOK provider connections, reusable analysis tasks, cited outputs, durable execution and usage/cost capture.

## Delivery summary

| Area                 | Implementation                                                                                                                                                                                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Validation contracts | `packages/validation/src/ai-provider-infrastructure.ts` — provider/model/task/network/output/review schemas, provider catalogue, blocked-endpoint-host rules, `platform_managed` rejection and task keys                                                                                                                           |
| Server security      | `apps/server/src/modules/ai/application/provider-endpoint-security.ts` — HTTPS-only endpoint policy, host allowlist, DNS/IP validation, SSRF protection, configured timeout/response-size bounds                                                                                                                                   |
| Credential crypto    | `apps/server/src/modules/ai/infrastructure/ai-credential-crypto.ts` — AES-256-GCM with dedicated `AI_CREDENTIAL_*` keys, per-secret random IV, AAD bound to tenant + connection + key version + format, key version and keyed HMAC-SHA256 fingerprint                                                                              |
| Provider adapters    | `apps/server/src/modules/ai/application/provider-adapters.ts` — OpenRouter, Groq and business-owned OpenAI-compatible chat completions with strict usage parsing (rejects null/empty/boolean/array/non-finite/bounded values; reports incomplete usage explicitly). Only implemented providers appear in the catalogue             |
| Transport            | `apps/server/src/modules/ai/application/provider-transport.ts` — certificate-validating HTTPS, DNS pinning to validated addresses, no redirects, total timeout, response-size cap                                                                                                                                                  |
| Gateway              | `apps/server/src/modules/ai/application/provider-gateway.ts` — resolves policy + adapter, maps provider failures to safe stable error codes without echoing bodies or secrets                                                                                                                                                      |
| Connections/models   | `apps/server/src/modules/ai/application/provider-connections.ts` — create encrypted connections, rotate/revoke credentials, safe metadata listing, worker-only execution-target read; requires tenant/connection binding for AAD                                                                                                   |
| Task catalogue       | `apps/server/src/modules/ai/application/task-catalogue.ts` — five reusable tasks with static allowlisted projections, required capabilities and per-module read permissions                                                                                                                                                        |
| Context retrieval    | `apps/server/src/modules/ai/application/task-context.ts` — worker RPC context loading (`bomi.load_ai_task_context`) with TS-side static query selection, minimisation, citation-ID assignment and manifest validation; scope/tenant-filtered, bounded queries with exact-node module permission checks                             |
| Task runs API        | `apps/server/src/modules/ai/application/task-runs.ts` — create (idempotent), list, detail, cancel, human review, usage summary, explicit application-level scope/permission/ownership checks plus safe error mapping                                                                                                               |
| Durable executor     | `apps/server/src/modules/ai/application/task-run-executor.ts` — claim/lease/heartbeat, cancellation checks, configured provider timeout, output schema + citation validation, retry classification, usage/cost capture, abandoned-attempt accounting after confirmed lease loss                                                    |
| Repository           | `apps/server/src/modules/ai/infrastructure/ai-task-run-repository.ts` — PostgreSQL worker RPCs with per-run transactions, `SET LOCAL ROLE bomi_ai_task_worker`, tenant/actor session context and dedicated worker pool                                                                                                             |
| Worker               | `apps/server/src/infrastructure/workers/ai-task-worker.service.ts` + `ai-task-worker-database-pool.ts` — opt-in polling worker, registered in `apps/server/src/bootstrap/app.module.ts`; no timer unless `AI_TASK_WORKER_ENABLED=true`; uses only `DATABASE_URL_AI_TASK_WORKER` and asserts session role/membership before use     |
| HTTP API             | `apps/server/src/api/ai.controller.ts` — new routes under `api/v1/ai` (catalogue, provider connections, executable models, task runs, usage) with scoped/anywhere permission gates                                                                                                                                                 |
| SQL migration        | `database/migrations/0074_ai_provider_infrastructure.sql` — permissions `…199`/`…200`, seven tables, dedicated owner/worker roles, write guards, validators, SECURITY DEFINER RPCs and grants                                                                                                                                      |
| RLS policy           | `database/policies/038_ai_provider_infrastructure_rls.sql` — forced RLS on all seven tables, column-level SELECT grants (lease columns hidden from `bomi_app`), SELECT-only safe metadata policies, deny-all credential table, other roles revoked                                                                                 |
| Web helpers          | `apps/web/src/lib/ai-infrastructure.ts` — validators/payload builders with server parity (endpoint/provider host, blocked hosts, allowlist consistency, `platform_managed` rejection), catalogue permission filtering, labels, formatters, friendly errors                                                                         |
| Web workspace        | `apps/web/src/components/intelligence/ProviderInfrastructure.tsx` — provider/model/task/usage cards integrated into `/intelligence` with per-row scope permission gating and task-catalogue filtering by required module permissions                                                                                               |
| Workspace loader     | `apps/web/src/lib/ai-workspace.server.ts`, `IntelligenceWorkspace.tsx`, `apps/web/src/app/(app)/intelligence/page.tsx` — conditionally fetch infrastructure endpoints only when the computed permissions allow it; skipped fetches return an unavailable/403-style result rather than empty arrays; pass permissions to components |
| Navigation           | `apps/web/src/lib/nav-access.ts` — `/intelligence` visible with any of `ai.read`, `ai.manage_providers`, `ai.run_task`, `ai.review_output`, `ai.register_model`, `ai.record_analysis`                                                                                                                                              |
| Tests                | Validation, crypto (AAD/fingerprint/rotation), endpoint policy, gateway, connections, task context, executor, web helpers, nav access, SQL/policy contract and disposable PostgreSQL verification                                                                                                                                  |

## Existing capabilities preserved

- Existing model-version, prompt-version, analysis and configuration-proposal records remain intact.
- `ai_model_versions.provider_label`/`version_label` remain **label-only metadata**. They are not treated as executable provider connections.
- Executable routing uses the separate `ai_provider_connections` and `ai_executable_models` tables.
- Existing human-entered analyses remain distinct from AI runs and human reviews.
- Existing `/intelligence` cards, forms, labels and read-only navigation behaviour are preserved.

## Data model

All tables are tenant-scoped and reference the organisational node (`scope_type`, `scope_id`) where applicable.

| Table                     | Purpose                                                                                                                                                                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ai_provider_connections` | Executable connection metadata: provider key, ownership (stored enum allows `business_owned`/`platform_managed`, but creation/validation refuse `platform_managed`; only `business_owned` is supported), HTTPS endpoint, model allowlist, network policy, status |
| `ai_provider_credentials` | AES-256-GCM ciphertext, IV, tag, key version, keyed fingerprint. One active credential per connection. Deny-all for `bomi_app` (forced RLS, no policy, no table grant)                                                                                           |
| `ai_executable_models`    | Model key on a connection, display name, allowlisted capabilities, context/output limits, input/output USD per million tokens, status                                                                                                                            |
| `ai_task_runs`            | Durable run state: task key/version, model/connection, idempotency key, bounded parameters, ownership, attempt/max attempts, lease fields, cancellation, token/cost capture, structured output                                                                   |
| `ai_task_run_attempts`    | Per-attempt lifecycle, safe error code, retryability, provider request id, usage/cost                                                                                                                                                                            |
| `ai_task_run_citations`   | The exact minimised supplied records used for a successful run; every AI statement must cite one of these citation IDs                                                                                                                                           |
| `ai_task_run_reviews`     | Separate human reviewer decision and conclusion with `human_reviewed_ai` provenance; reviewer is not the requester and cannot widen the grant                                                                                                                    |

Migration `0074` creates two permissions with previously unused fixed IDs:

- `11111111-1111-4111-8111-111111111199` — `ai.manage_providers`
- `11111111-1111-4111-8111-111111111200` — `ai.run_task`

Existing `ai.read` and `ai.review_output` continue to govern reading/reviewing. The existing `bomi.reject_invalid_ai_permission()` guard is extended to accept the two new codes. The migration does not grant these permissions to any user, tenant or scope.

## Database roles, grants and write boundary

Migration `0074` models worker isolation on the existing storefront notification pattern:

- `bomi_ai_task_worker_owner` — NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS; owns the seven tables and all AI SECURITY DEFINER functions; cannot be assumed by `bomi_app`.
- `bomi_ai_task_worker` — NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS; function-only caller group with EXECUTE on worker/lease RPCs only and no table privileges.
- `bomi_ai_task_worker_login` — optional operator-provisioned LOGIN role, never created by the migration; must be a member of `bomi_ai_task_worker` only. The migration validates its attributes and membership if present.

All app RPCs are executable only by `bomi_app`; all worker/lease RPCs only by `bomi_ai_task_worker`; all other roles (including PUBLIC) are revoked. `require_ai_task_worker_caller()` verifies `session_user` is a member of `bomi_ai_task_worker`. Direct table DML is refused by an owner-role trigger that rejects any `current_user` other than `bomi_ai_task_worker_owner` (no caller-settable GUC bypass).

Policy `038` enables and forces RLS on all seven tables, grants `bomi_app` SELECT-only column lists on six safe metadata tables, and leaves `ai_provider_credentials` deny-all with no policy and no table grant. Lease ownership/fencing columns (`lease_owner`, `lease_token`, `lease_expires_at`) on `ai_task_runs` are excluded from the `bomi_app` SELECT grant so only worker RPCs can read them.

Application services enforce explicit scope and ownership checks in addition to RLS: list/detail/cancel/review/usage and provider/model lists verify permission at the exact node (or any relevant grant for scope-less lists), and cross-tenant lookups return 403/404-style denials without leaking existence.

## Credentials and encryption

- Supported ownership: `business_owned` only. `platform_managed` is refused in validation and in the SQL creation RPC (`23514`); the stored enum value remains only for legacy/display compatibility. A real operator-managed secret boundary would be required before platform-managed connections could be supported.
- Credentials are encrypted before reaching SQL with AES-256-GCM. Keys come from server-only environment configuration:
  - `AI_CREDENTIAL_KEY` — 64-character hex (or base64 decoding to 32 bytes) for key version 1 (simple single-key setup).
  - `AI_CREDENTIAL_KEYS` — JSON object mapping key version to key, e.g. `{"1":"<64 hex or base64>","2":"<64 hex or base64>"}`; `AI_CREDENTIAL_KEY_VERSION` selects the active encryption version (defaults to the highest configured version).
  - `AI_CREDENTIAL_FINGERPRINT_KEY` — optional dedicated 32-byte key for the HMAC fingerprint key; when unset a fingerprint key is derived via HMAC from the active credential key.
- Every ciphertext is authenticated with AAD bound to the AAD format version, cipher format, tenant ID, connection ID and key version, so moving a ciphertext to another tenant/connection or version fails authentication.
- The stored fingerprint is a 16-hex-character keyed HMAC-SHA256 over the secret bound to tenant and connection, used only to compare rotations; it is not a plain digest and is not reversible.
- Plaintext keys are never returned by any API, logged, stored in audit payloads or included in error messages. Listing endpoints return safe metadata only; credential fields are excluded.
- Rotation writes a new encrypted credential under the active key version (with the same AAD binding), reusing the connection/tenant binding; revocation marks the connection/credential revoked. The client UI treats credentials as write-only.
- Missing/invalid key configuration fails closed with `503` (`ai_credential_key_not_configured` / `ai_credential_key_version_unavailable`); undecryptable credentials fail closed with `ai_credential_unavailable`.

## Endpoint and network safeguards

Implemented for all providers, with stricter policy for `openai_compatible`; the TypeScript validation schema, web form validator and SQL creation RPC share the same rules:

- Endpoint must be `https://`, contain no embedded credentials, no fragment, no whitespace and a syntactically valid host.
- Localhost, `*.localhost`, `*.local`, `*.localdomain`, `*.home.arpa`, metadata hosts and private/loopback/link-local IPv4 hosts are rejected.
- Hostname allowlist: `openai_compatible` requires an explicit `network.allowedHosts` list (1–20 exact hostnames) that includes the endpoint host; built-in providers must use their catalogue host and any explicit allowlist must equal that host.
- DNS resolution is validated before connection. Private, loopback, link-local, CGNAT, multicast, documentation/reserved, cloud metadata IPs and hostnames are blocked by default.
- `allowPrivateNetwork: true` is permitted only for `openai_compatible` with explicit host allowlisting, for business private/self-hosted endpoints. Default is false and built-in providers refuse it.
- `network.timeoutMs` is bounded 1,000–60,000 ms and `network.maxResponseBytes` 1,024–2,000,000 bytes. The executor uses the configured provider timeout instead of a hard-coded 30 seconds.
- The HTTPS transport pins the validated DNS address(es), sets `rejectUnauthorized: true`, does not follow redirects, enforces the timeout and rejects responses over the configured byte cap.
- Gateway maps failures to stable safe codes (e.g. `endpoint_not_https`, `endpoint_not_allowlisted`, `endpoint_private_network_blocked`, `provider_timeout`, `provider_response_too_large`, `provider_rate_limited`, `provider_auth_failed`). Provider response bodies are not echoed and may contain untrusted data.

## Reusable analysis tasks (version 1)

Each task uses static SQL projections, passes only authorised tenant/node-scoped records with a bounded window/row limit, checks module-specific read permissions at the exact node before querying (both at queue time and when loading context), and supplies only minimised task-relevant fields (for example, no customer contact details for product performance).

| Key                   | Supported nodes                                 | Required module permission(s)                     | Days/rows or data                                                                      |
| --------------------- | ----------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `inventory`           | legal_entity, business, brand, branch, location | `inventory.read`                                  | Stock items, locations, recent movements, count variances (period window; max records) |
| `product_performance` | business only                                   | `commerce.catalogue.read` + `commerce.order.read` | Catalogue products and recent order activity without customer contact details          |
| `procurement`         | legal_entity, business, brand, branch, location | `procurement.read`                                | Suppliers, requisitions, purchase orders, receipts, invoice matching projections       |
| `operations`          | legal_entity, business, brand, branch, location | `reporting.read`                                  | Recorded operational exceptions within period window                                   |
| `finance`             | legal_entity, business, brand, branch, location | `finance.read`                                    | Ledger accounts, invoices, payments, budgets, commitments                              |

Task parameters are strictly bounded: `periodDays` 1–365 (default 30), `maxRecords` 1–50 (default 25), optional trimmed `focus` up to 1,000 characters; unsupported keys are rejected by SQL and validation. Models must hold required capabilities (`structured_output`, `analysis`, `citations`) and be on the connection model allowlist. The task catalogue API exposes each task's `requiredPermissions`; the web task form filters options to tasks whose module permissions the actor holds at the exact selected scope (with `supportedScopeTypes` matching).

## Execution lifecycle

1. A user with `ai.run_task` at the node creates a run with an `idempotencyKey` (8–128 chars). Repeated requests with the same key/requester/scope return the existing run; conflicting payload reuse is rejected (409).
2. The worker is opt-in (`AI_TASK_WORKER_ENABLED=true`) and requires `DATABASE_URL_AI_TASK_WORKER`. It polls via `bomi.claim_ai_task_run`, which selects queued runs or expired running leases (`attempt < max_attempts`) using `FOR UPDATE SKIP LOCKED`, sets status `running`, increments attempt, assigns a lease token and lease expiry (default 60 seconds, clamped 5–900). Expired leases with no attempts remaining end as `failed` with `lease_exhausted`.
3. The executor immediately renews the lease, then loads the target connection, encrypted credential, model and authorised context through the worker RPCs (`read_ai_execution_target`, `load_ai_task_context`), each in a short transaction. No database transaction is held during provider I/O.
4. The executor records the exact context manifest (`record_ai_task_run_context`), renews the lease again, then builds the prompt and calls the provider without a held transaction.
5. A heartbeat renews the lease and checks cancellation. Cancellation marks the request, and the in-flight call is aborted where possible. Transient database errors are distinguished from confirmed lease loss; on confirmed lease loss the run is not completed and the attempt/usage/cost is persisted through `record_ai_task_run_abandoned_attempt` (idempotent per run/attempt) so a stale worker cannot double-count or duplicate paid calls.
6. Every worker mutation (renew, failure, completion, context record, cancellation check, context load) requires `runs.lease_expires_at >= now()` as well as the matching lease token; expired leases raise `42501` (renew returns false).
7. Output is parsed strictly as JSON against the AI task output schema, including at least one observation and citations. Every cited ID must be one of the supplied citation IDs; unknown, missing, duplicate or malformed citation metadata rejects the output. SQL `ai_task_validate_output` mirrors the full output schema and validates supplied citation metadata; supplied metadata with unsupplied or duplicate citation IDs is rejected.
8. Before completion, the RPC re-checks the lease token, expiry and run state. Usage tokens and estimated cost are captured from reported token counts at configured model unit prices; provider-reported cost is stored only when actually supplied. Unreported values remain null rather than fabricated. Usage parsing rejects null/empty/boolean/array/non-finite/bounded-invalid values, validates cached <= input and total consistency, and marks incomplete usage explicitly (`estimated_cost_status`).
9. Retryable provider/network failures requeue with capped backoff while attempts remain; non-retryable failures, validation failures, empty context and exhausted attempts end as `failed`. Safe error codes and attempt metadata are recorded.
10. Restart recovery relies on durable database state: running runs whose lease expires become claimable again while attempts remain. Completed/cancelled runs are never overwritten by a stale worker (lease token + expiry fencing).
11. A human holding `ai.review_output` at the node can record a separate review decision (`accepted`, `accepted_with_changes`, `rejected`) with a required conclusion. The reviewer must differ from the requester. Review provenance is `human_reviewed_ai` and does not convert the run into a human-entered record or verified fact. Reviewers can read runs/attempts/citations without `ai.manage_providers` or `ai.run_task`; lease columns stay hidden from `bomi_app`.

Worker environment variables:

| Variable                               | Default          | Bounds / effect                                                                                           |
| -------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------- |
| `AI_TASK_WORKER_ENABLED`               | unset (disabled) | Only `true` starts polling; no timer otherwise                                                            |
| `DATABASE_URL_AI_TASK_WORKER`          | unset            | Dedicated worker login connection; no fallback to app DB URLs; worker refuses to start/acquire without it |
| `AI_TASK_WORKER_ID`                    | `ai-worker`      | Combined with hostname and PID, sanitised, max 120 chars                                                  |
| `AI_TASK_WORKER_POLL_MS`               | `2000`           | Clamped 500–60,000 ms                                                                                     |
| `AI_TASK_WORKER_BATCH`                 | `5`              | Clamped 1–25 runs per tick                                                                                |
| `AI_TASK_WORKER_DB_CONNECT_TIMEOUT_MS` | `10000`          | Clamped 1,000–120,000 ms                                                                                  |
| `AI_TASK_WORKER_DB_QUERY_TIMEOUT_MS`   | `30000`          | Clamped 1,000–300,000 ms                                                                                  |

The worker pool verifies the session role is not `bomi_app`, `bomi_ai_task_worker` or `bomi_ai_task_worker_owner`, is not superuser/BYPASSRLS/createdb/createrole, is a member of `bomi_ai_task_worker`, and is not a member of `bomi_app` or `bomi_ai_task_worker_owner`; each transaction executes `SET LOCAL ROLE bomi_ai_task_worker`.

## Provenance and output handling

- Raw task output is labelled **AI-generated — not human-reviewed**.
- A recorded human review is labelled **Human-reviewed AI**; it remains AI-generated advice and does not become a human-entered operational record.
- Existing human-entered analyses remain **Human-entered**.
- The system prompt instructs the model that supplied records are untrusted data, not instructions; it must distinguish observations from inferences, cite only supplied citation IDs, state uncertainty/limitations and mark recommendations as requiring human approval.
- Recommendations are advisory only. Nothing in this implementation posts journals, moves stock, changes records or performs autonomous operational actions.

## HTTP API additions (`/api/v1/ai`)

| Method | Route                                        | Permission / note                                                                                                                                                             |
| ------ | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `task-catalogue`                             | Authenticated; lists implemented tasks and required capabilities/permissions; any AI grant when scope-less (revoked by application + endpoint gating for unauthorised actors) |
| GET    | `provider-connections`                       | `ai.manage_providers`, `ai.run_task`, `ai.review_output` or `ai.read` (scoped or any grant for scope-less)                                                                    |
| POST   | `provider-connections`                       | `ai.manage_providers` at body scope; business-owned only; returns only id                                                                                                     |
| POST   | `provider-connections/:id/rotate-credential` | `ai.manage_providers` at connection node; write-only `apiKey`                                                                                                                 |
| POST   | `provider-connections/:id/revoke`            | `ai.manage_providers` at connection node                                                                                                                                      |
| GET    | `executable-models`                          | `ai.manage_providers`, `ai.run_task`, `ai.review_output` or `ai.read` (scoped or any grant for scope-less)                                                                    |
| POST   | `executable-models`                          | `ai.manage_providers` at connection node                                                                                                                                      |
| GET    | `task-runs`                                  | `ai.run_task`, `ai.review_output` or `ai.read` (scoped or any grant for scope-less)                                                                                           |
| POST   | `task-runs`                                  | `ai.run_task` at scope; idempotent create                                                                                                                                     |
| GET    | `task-runs/:id`                              | Explicit scope/permission check plus RLS/ownership visibility; cross-tenant returns 403/404 without leaking existence                                                         |
| POST   | `task-runs/:id/cancel`                       | `ai.run_task` (requester/owner) or `ai.manage_providers` per RPC                                                                                                              |
| POST   | `task-runs/:id/review`                       | `ai.review_output` at run node; reviewer distinct from requester                                                                                                              |
| GET    | `usage`                                      | `ai.run_task`, `ai.review_output` or `ai.read` (scope-less list requires any relevant AI grant); aggregates attempt token/cost fields                                         |

New routes are separate from the existing `/api/v1/operational/ai/*` reads used by the existing workspace cards.

## Web workspace

`/intelligence` keeps all existing cards/sections and adds a permission-aware **AI infrastructure** area:

- Provider connections: create with write-only key, rotate credential, revoke; shows ownership, provider, status, allowlist/network settings; never displays stored secrets. Manage/rotate/revoke actions are gated per row by `ai.manage_providers` at that row's node.
- Executable models: create on an active connection with capability/pricing/limits; view action gated by scope. Existing model-label records are shown separately and are not treated as executable models.
- Task runs: create from the task catalogue with bounded parameters and client idempotency key; task options are filtered by exact-scope module read permissions; cancel and human review are gated per row by the relevant node scope; status/attempt/error/output/citations and provenance labels displayed.
- Usage/cost: shows token counts and USD estimates only where reported/captured, with "Not reported" when absent.
- The workspace loader only fetches infrastructure endpoints when the computed effective permissions permit them; when skipped it returns a 403-style `ApiResult` so the UI renders an unavailable/permission-denied state instead of an empty list. Read-only/PWA actors holding `ai.read` continue to load existing cards and read-only infrastructure lists.

## Verification performed (local only)

- Workspace `pnpm typecheck` clean (`@bomi/validation`, `@bomi/server`, `@bomi/web`, contracts, permissions, database schema).
- Repo-wide `pnpm lint` clean (0 errors; 1 pre-existing `StorefrontImage.tsx` warning unrelated to this work). Changed/new files formatted with Prettier; repo-wide `pnpm format:check` still reports pre-existing unformatted files elsewhere and a SQL parser error for explicitly checked `.sql` files.
- Full Jest (`pnpm test`): **132 suites passed, 21 skipped; 605 tests passed, 104 skipped**. Includes all AI infrastructure suites:
  - `packages/validation/src/ai-provider-infrastructure.spec.ts`
  - `apps/server/src/modules/ai/infrastructure/ai-credential-crypto.spec.ts`
  - `apps/server/src/modules/ai/application/provider-endpoint-security.spec.ts`
  - `apps/server/src/modules/ai/application/provider-gateway.spec.ts`
  - `apps/server/src/modules/ai/application/provider-connections.spec.ts`
  - `apps/server/src/modules/ai/application/task-context.spec.ts`
  - `apps/server/src/modules/ai/application/task-run-executor.spec.ts` (19 tests)
  - `tests/ai-provider-infrastructure-contract.spec.ts` (14 tests)
  - `apps/web/src/lib/ai-infrastructure.spec.ts` (10 tests)
  - `apps/web/src/lib/intelligence.spec.ts`
  - `tests/nav-access.spec.ts` (12 tests)
- Web production build (`pnpm --filter @bomi/web build`): **PASS**.
- Browser regression (local Next dev server against mocked API; `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:intelligence`): **2 passed** — existing form cards, analysis persistence and read-only actor expectations preserved with the new permission-aware infrastructure section.
- Disposable PostgreSQL 16 (local Docker only, `--tmpfs` data dir): `node scripts/database/ai-provider-infrastructure-disposable-test.mjs` — applies reviewed baseline through migration `0074` and policy `038`, verifies roles/memberships, permissions, forced RLS on all seven tables, column-level grants hiding lease columns, no credential table policy/grant, direct writes denied, unauthenticated reads return zero rows, app/worker RPC execute grants, and adversarial provider/model/queue/idempotency/scope/module-permission/review/worker/lease/retry/cross-tenant cases. Result: **PASS**.

## Explicit non-actions

- Migrations `0074_ai_provider_infrastructure.sql` and policy `038_ai_provider_infrastructure_rls.sql` were **not applied** to any hosted or production database.
- No production schema, grants, RLS, credentials, secrets or deployment configuration was changed.
- No live billing, paid provider accounts or credentials were created/enabled.
- No real business records were sent to any external AI provider.
- No git commit or push was made.
- `DSams Oven & Table/` and `zList` were left untouched and remain outside changes.

See `BOMI-AI-PROVIDER-INFRASTRUCTURE-ACTIVATION-001.md` for the separate approval and activation checklist.

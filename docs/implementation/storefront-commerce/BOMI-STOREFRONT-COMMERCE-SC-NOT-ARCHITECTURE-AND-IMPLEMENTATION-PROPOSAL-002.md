# BOMI Storefront Commerce — SC-NOT notifications architecture and implementation proposal 002 (revised)

**Date:** 16 December 2026
**Package:** SC-NOT — Notifications (planning label **H**)
**Status:** **REVISED PROPOSAL — OWNER REVIEW IN PROGRESS; NO IMPLEMENTATION AUTHORISED**
**Supersedes for current owner review:** `BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-001.md` (preserved as historical revision; its central architecture remains approved in principle, and this revision adds the owner-requested design refinements and narrows the initial scope).
**Authority:** Design revision only following the owner's SC-NOT review follow-up of 16 December 2026. This document authorises nothing: no code, migration, database role/function, permission seed, environment variable, provider account, credential, real message, hosted change, commit/push/deploy or D Sams/zList change. Accepted SC-ORD and SC-INT-PRE-01 implementation is not modified.
**Baseline:** SC-FND/SC-REG/SC-CAT/SC-DEL/SC-ORD owner-accepted local implementations; SC-INT-PRE-01 owner-accepted implemented/verified staging scope at final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06`; migration head `0035` (applied/verified hosted staging — do not reapply); SC-PAY not implemented; generic `bomi_job_outbox`/`OutboxJobWorker` remain proposed/local primitives and pgmq is inactive; ADR-008/ADR-009/ADR-014 and OD-17/OD-20/OD-27 remain relevant and owner decisions in §14 remain open.

---

## 0. Owner-approved direction and how this revision responds

Preserved owner-approved direction:

- Transactional notification intent and delivery records.
- Provider-neutral adapters, mock-first.
- Dedicated notification worker and least-privilege execution.
- Tenant isolation, RLS/FORCE and explicit ACLs.
- Idempotent processing, bounded retries and dead-letter visibility.
- Built-in approved templates initially.
- Storefront-scoped notification administration.
- Separate provider activation gate.
- SC-PAY, D Sams and custom frontend work excluded.

Refinement mapping:

| Owner refinement | Revised proposal section |
| --- | --- |
| 1. Atomic order-event/intent persistence and disabled/failure semantics | §2 |
| 2. Worker threat model, ACL matrix, tenant context, crash/concurrency recovery | §4, §5.5–§5.6, §11.3 |
| 3. No exactly-once external delivery guarantee; achievable idempotency controls | §3 |
| 4. Separate transactional preference, legal opt-out, provider suppression, marketing consent | §7 |
| 5. Tracking-link Option B separately reviewed SC-ORD change; no incidental guest-tracking edits | §8.4 |
| 6. Built-in templates only; defer tenant editing and real test sends | §8, §9, §10 |
| 7. Order transition outcome when notification-intent write fails; fail-safe/recovery | §2.3–§2.5 |
| 8. Minimal customer-safe projection and proof boundary for internal data/credentials | §8.2–§8.3, §11.3 |
| 9. Explicit role/function privilege matrix and adversarial disposable PostgreSQL tests | §5, §11.3 |
| 10. Reconcile H1–H6 sequence with revised initial scope | §10 |

---

## 1. Revised scope, exclusions and dependencies

### 1.1 Initial implementation scope (only once separately authorised)

- Order-status notification intent capture in the existing order transaction.
- Built-in approved email templates (compiled/versioned server-side; no tenant template database/editor).
- Mock email adapter and mock SMS adapter/interface only; **no real SMS provider and no real email/SMS sending**.
- Notification lifecycle state machine, idempotency, bounded retries, lease recovery and dead-letter handling.
- Transactional notification preferences, legal opt-out handling, provider-suppression model and consent separation.
- Redacted audit trail and delivery/attempt history (no raw PII/body/internal notes).
- Permission-protected, storefront-scoped notification administration.
- Customer opt-out flow (signed opaque token; local/disposable simulation; no real provider link delivery).
- Local Jest/typecheck/build/lint and disposable PostgreSQL verification only.
- Future additive migration plan (§5/§8/§11) — **nothing created or applied by this proposal**.

### 1.2 Deferred beyond the initial implementation (separate owner decision/authorisation)

- Real provider integration and activation (email and SMS), provider accounts, domain authentication, webhook ingestion, real sends, provider costs/secrets.
- Real email/SMS messages of any kind; real external test sends.
- Tenant template editing/versioning UI/API and any template database table; test-send endpoint/action.
- Payment notifications (SC-PAY contracts/events do not exist).
- Tracking-link Option B and any change to existing guest tracking/SC-ORD contracts (separate SC-ORD-reviewed change; see §8.4).
- Retention cleanup automation for notification records (owner/legal policy first).
- Any hosted migration/deployment/staging verification (separate hosted authorisation after local implementation acceptance).

### 1.3 Explicit exclusions (preserved)

- Marketing campaigns, promotional messages, newsletters, segmentation/automation, bulk/blast tools.
- WhatsApp/chat integration, chat widgets/social messaging/conversational bots.
- Third-party dispatch messaging/courier/rider messaging, F&B/kitchen operations messaging, internal staff chat/push.
- Payment implementation/reconciliation/refunds/receipts/tax invoices/card data (SC-PAY).
- Customer account/registration/history (SC-CUS), storefront template/custom frontend integration (SC-INT), D Sams changes, unrelated workstreams, `zList`.
- Rewriting accepted SC-ORD/SC-INT-PRE-01/SC-FND scope or applied migrations; no new IMPL/STEP/P22 identifier.

### 1.4 Dependencies and constraints

- **SC-ORD:** existing order creation/status transitions and `commerce_order_events`; guest tracking token/cookie remains unchanged. SC-NOT adds an additive hook inside the existing transaction only for configured notification events.
- **Migrations:** migration head `0035` is applied/verified hosted staging — **do not reapply**. Future SC-NOT migration numbers are proposed only; confirm actual head at implementation start.
- **Provider:** mock adapters only; provider activation and secrets are a separate gate. No provider SDK/account/domain/API key/webhook exists in initial scope.
- **Legal/privacy:** transaction-notification basis, legal opt-out semantics, preference semantics and retention require owner/legal decisions (OD-17; §14); marketing consent remains a separate existing `commerce_consents` concept and is not used for transactional sends.
- **Security baseline:** RLS + FORCE, least-privilege roles/functions, no PUBLIC, no service role in browser, no secrets in browser/logs/Git; dedicated worker credential remains server-side.

---

## 2. Order transaction and notification-intent persistence (refinements 1 and 7)

### 2.1 Atomic persistence rule

Notification intent rows are written **in the same PostgreSQL transaction** as the triggering `commerce_order_events` row:

1. Existing SC-ORD order creation or status update performs its existing validation, locking, order/event write and audit calls unchanged.
2. Immediately after the order event is written, the application calls the restricted enqueue function `bomi.commerce_enqueue_notification_intent(order_id, order_event_id, event_code)` (name indicative; §5.2) under the existing request role `bomi_app` and current tenant/storefront/operator context.
3. The function verifies that the event belongs to that order/tenant/storefront and that the event is customer-safe/allowlisted (for example `order_placed`/`status_confirmed`/`status_preparing`/`status_ready`/`status_out_for_delivery`/`status_completed`/`status_cancelled`/`status_rejected`). It verifies the storefront notification setting is enabled and channel/event mapping applies, then inserts one idempotent intent row per enabled channel with a deterministic unique key. Internal events (for example assignment) are ignored and never fail the operation.
4. Transaction commits; both the order/event change and notification intents become durable together. No provider call, template network lookup, worker wake-up dependency or external I/O occurs in the request transaction. Worker processing after commit is asynchronous and may retry/fail/suppress without changing the committed order.

### 2.2 When notifications are disabled

- Storefront notifications are **disabled by default** (`commerce_notification_settings` default `enabled=false`; no settings row = disabled).
- When disabled at the time of the order/status transaction, the hook does not insert notification rows and does not fail because of notifications. The order/status transition commits normally. No `queued`, `suppressed` or audit notification rows are created.
- Disabled channels/events similarly create no row for that channel/event.
- Enabling is a separate explicit operator action (permission `commerce.notification.operate`, audited; §9) in the initial mock-only environment. Disabling stops future intents; it does not delete/alter existing rows. Re-enabling affects future transitions only; no automatic historical backfill is in initial scope.

### 2.3 Failure semantics when notifications are enabled

**Chosen default: fail-closed atomically — the order/status transition is rejected/rolled back, then retried by the caller/operator.** There is no committed order change without its required notification intent while notifications are enabled.

| Scenario | Notification persistence result | Order/event transaction result | Caller/API result and recovery |
| --- | --- | --- | --- |
| Notifications disabled for storefront/channel/event | No intent attempted | Commits normally | No error; no notification record |
| Enabled; enqueue succeeds | Intent row(s) committed | Commits atomically with intents | Order/status success; worker processes later |
| Enabled; enqueue fails with DB error (timeout, connection loss, check/constraint error, deadlock, serialization, missing privilege, unexpected schema state) | Transaction aborts including enqueue partial writes | **Entire transaction rolled back**: no order/order lines/order event/audit/customer-consent writes for that attempt, or no status/event/audit change for an update | Safe error returned (no internal detail/secrets). Order creation: client retries with the same Idempotency-Key; since rollback left no stored order, a successful retry creates one order and its intents. Operator status update: prior status/event/audit remain unchanged; operator reloads and retries. No background compensating write, no silent skip, no provider call. |
| Enabled; duplicate/conflicting intent unique key arises | Function raises; transaction aborts | Entire transaction rolled back; existing committed rows untouched | Treated as an incident/invariant violation; retry only after cause fixed; duplicate send cannot arise from this path because the intent was not committed. |
| Enabled; enqueue function validation rejects event/order relationship or configuration | Function raises; transaction aborts | Entire transaction rolled back | Safe validation/permission error; fix caller/configuration; no partial intent. |
| Enabled; failure occurs after commit (template/render/config, worker, provider) | Intent already committed | Order/status remains committed | Worker marks retry/dead-letter/suppressed visibly; operator recovers via retry/requeue/cancel or configuration fix; order is never rolled back for post-commit notification failure. |

- **Serialization/deadlock retries:** existing database conventions apply (safe error/retry by caller); SC-NOT does not introduce hidden background retries inside the request transaction. An operator/API retry is a fresh transaction that revalidates the order transition and idempotency as existing SC-ORD code does.
- **No provider dependency in write path:** provider/mock adapter failures, template rendering issues and worker unavailability cannot reject or roll back an order/status transition because they occur after commit.
- **Fail-safe if worker is unconfigured:** orders still commit with durable intents when enabled; rows remain `queued`/visible with an operational warning (no provider/worker sends); once worker env is configured/recovered they process. This is preferred to silently not creating intents.
- **Enabling validation:** operator enable action requires built-in template/render configuration present in code and valid channel settings; if validation fails, the enable action fails and setting remains disabled. Enabling does not require a real provider in initial mock-only scope (mock adapter mode must be explicit).
- Alternative fail-open behaviour (commit order and record a failure row while returning success) is **not selected**; adopting it would require an explicit later owner decision and would weaken the transactional guarantee.

### 2.4 Operational recovery after intent persistence failure

| Failure class | Detection / visibility | Recovery |
| --- | --- | --- |
| Transient DB/connection/serialization error in enqueue | Request failure log with safe correlation/code (no PII); no partial DB state | Caller/operator retries the failed order/status operation; idempotency key/state check protects retries; investigate DB health if repeated |
| Schema/privilege/constraint misconfiguration | Safe API error plus server error metric/log; no order change | Stop writes/disable notifications if needed? Disabling requires operator permission; fix migration/ACL/config through separately authorised path; retry failed operation; incident/audit review |
| Duplicate/conflict invariant | Safe conflict error; existing state unchanged | Inspect event/idempotency mapping; no duplicate notification committed; fix cause before retry |
| Post-commit render/worker/provider failure | Notification row status/attempts/dead-letter visible in admin; worker/service logs error codes only | Fix configuration/provider state; operator retry/requeue within policy; suppression/opt-out never bypassed; dead-letter evidence retained |
| Worker unavailable/crashed | Queue age/status visible in admin; worker heartbeat/log safe warning; lease recovery (§4.4) | Restore worker process/credential; expired leases are reaped/reclaimed; bounded attempts prevent loops; dead-letter visible |

---

## 3. Notification state machine, idempotency and delivery guarantees (refinement 3)

### 3.1 Explicit guarantee

**Exactly-once external delivery is not guaranteed.** The system provides transactional intent durability, at-most-one active processing lease per notification at a time, idempotent intent creation and bounded at-least-once processing. External delivery may be attempted more than once and cannot be guaranteed to reach the recipient.

Sources of duplicate or non-delivery risk include: worker crash/timeout after the provider accepts a message but before result recording; ambiguous provider timeout/outcome; provider-side duplicate acceptance if it does not honour idempotency keys; lease expiry while a slow worker is still sending; provider outage/rate limits; recipient mailbox/SMS filtering. No status label may claim exactly-once delivery or guaranteed receipt.

### 3.2 Statuses and transitions

Proposed notification statuses (constraints enforced in DB):

| Status | Meaning | Allowed next states |
| --- | --- | --- |
| `queued` | Intent persisted, ready when due | `processing`, `cancelled`, `suppressed` (pre-send policy) |
| `processing` | Claimed by worker with active lease; attempt count incremented | `sent` (provider accepted), `retry_scheduled`, `failed` (permanent), `dead_letter`, `suppressed` (pre-send policy), or reclaim via expired-lease recovery |
| `sent` | Provider adapter accepted/returned acceptance; **does not prove delivery** | Provider-confirmed status later (deferred real-provider phase: `delivered`/`bounced`/`complained`); initial mock mode ends at mock-accepted label |
| `retry_scheduled` | Transient failure/outcome unknown; next attempt due later within budget | `processing` (when due), `cancelled`, `suppressed` |
| `failed` | Permanent/provider-terminal failure (non-retryable) | Operator requeue only if allowed policy/status (may become `retry_scheduled`), `cancelled`? no |
| `dead_letter` | Attempts exhausted or terminal policy failure; visible/retryable by operator | Operator requeue within cap; otherwise terminal retained |
| `suppressed` | Blocked pre-send by disabled/no recipient/legal/preference/provider suppression; no retry | Terminal; may be audited/read; not blindly requeued |
| `cancelled` | Queued/retry row cancelled by authorised operator or stale policy | Terminal |

- `attempt_count` increments when a lease is claimed (including crashed attempts), so crashed/expired leases cannot retry forever. `max_attempts` is bounded (proposal default 5; owner decision). `requeue_count` bounds operator retries (proposal default max 3; owner decision).
- Attempt history is append-only per outcome/recovery; state updates are audited. Pre-send suppression may occur at claim/prepare and records a safe reason code only.
- Mock adapter outcomes are explicitly labelled mock (`mock_accepted`, `mock_transient_failure`, etc.) and never presented as real `delivered`.

### 3.3 Achievable idempotency controls

- **Intent:** unique deterministic key per `(tenant_id, storefront_id, order_id, order_event_id, event_code, channel)` prevents duplicate intent rows for retried/duplicated capture; order idempotency key retries return the existing order without re-running event capture; internal events cannot create intents.
- **Claim/processing:** `FOR UPDATE SKIP LOCKED` + per-claim lease token; only one active lease per notification; claim/results are single transactions; lease is recorded/verified and reaped after expiry; stale worker result is rejected once lease is lost/reclaimed.
- **Provider send:** opaque notification ID sent as provider idempotency key where the adapter/provider supports it (mock adapter honours it in tests); adapters must not generate a new idempotency key for retries of the same notification. This reduces, but does not eliminate, duplicate external messages.
- **Ambiguous outcome:** timeout/connection loss after send starts is classified as `outcome_unknown`/transient; bounded retry follows policy with provider idempotency key; operators see duplicate-risk label. If owner later prefers no retry on ambiguous outcomes, that is a provider-phase policy decision.
- **No cross-channel fallback by default:** channel attempts are independent; failure on email does not automatically send SMS (avoids surprise duplicates/consent issues).
- **Webhooks (deferred provider phase):** signature verification and unique provider event ID dedupe required before activation; not part of initial mock-only scope.
- **Policy:** duplicate-attempt recognition/visibility in admin; dead-letter retained; never auto-delete on success; no guaranteed-delivery claim.

---

## 4. Dedicated worker threat model, tenant context and recovery (refinement 2)

### 4.1 Assets, trust boundaries and assumptions

- **Assets:** notification intents/statuses/attempts, preferences/suppressions/opt-out tokens, order contact data and public references, internal order event notes/reasons/operator identities/guest access secrets (must never enter messages), audit trail, provider credentials (future), worker DB credential, recipient-hash secret, notification tables.
- **Trust boundaries:** browser/storefront clients are untrusted; storefront service credentials can only invoke scoped public API; authenticated operators are tenant/business scoped; `bomi_app` is the server request DB role (trusted request runtime, broad existing commerce privileges; assumed potentially compromised for least-privilege separation); `bomi_notification_worker_login` is the worker runtime credential (assumed potentially compromised); migration/admin roles are privileged deployment-time roles, not runtime; database owner/superuser is trusted deployment boundary; external provider (future) is untrusted network input.
- **Assumptions:** TLS to provider (future), secrets only in server env stores, existing accepted RLS/auth model for request context, no custom GUC or caller-supplied tenant ID used as worker authorization, migration/admin prerequisites controlled by owner like 0035.

### 4.2 Threat model and controls

| Threat / misuse | Control |
| --- | --- |
| Compromised `bomi_app` calls worker claim/prepare/record functions or reads raw recipient data | `bomi_app` has no EXECUTE on worker functions, no membership in worker/owner roles, cannot `SET ROLE` to them; notification tables contain no raw recipient/body; direct SELECT restricted by RLS to authorised operator reads with masked recipient; worker functions owned by separate NOLOGIN role and EXECUTE granted only to worker caller role |
| Compromised worker credential reads unrelated commerce/internal data or guest credentials | Worker caller has **no direct table privileges**; only EXECUTE on narrow SECURITY DEFINER worker functions; projection function returns only allowlisted public/contact fields for one leased notification; owner role has column-level source grants excluding guest token/hash, order event payload/reasons, idempotency/address fields; no INSERT/UPDATE/DELETE on order/other modules |
| Worker credential runs arbitrary tenant query or passes forged tenant/notification ID | Worker functions accept only leased `notification_id` + opaque lease token (never tenant ID for authorization); tenant is derived from stored row; lease token validated/matched/expiry-checked; function uses schema-qualified objects and fixed `search_path=pg_catalog` |
| CSV/ACL drift, default PUBLIC EXECUTE or legacy role grants | Explicit revoke/reconcile ACLs on every function/table; PUBLIC/anon/authenticated/service_role/bomi_login denied; migration asserts ACL exactly owner/worker/caller as intended; disposable adversarial tests; no CREATE on schema to runtime roles |
| Malicious/slow worker causes duplicate sends or lost rows | Active lease, bounded lease, attempt count incremented at claim, reaper recovers expired leases, stale lease results rejected, provider idempotency key; duplicate risk explicitly documented (§3); capped attempts/dead-letter |
| Operator A reads/requeues/changes Tenant B or lacks permission | RLS + FORCE, operator functions check active membership/current tenant/exact `commerce.notification.*` grant; no self-grant; API/RLS denial tests; audit actor recorded |
| Customer/storefront credential accesses notification log or forges opt-out for another customer | Public/storefront has no direct table grants/read policies; opt-out endpoint takes only opaque high-entropy token (hash stored, expiry/purpose/used/revoked/storefront-bound, rate-limited) and never exposes order/notification data; marketing consent not touched |
| Internal notes/operator identities/guest credentials leak into rendered messages or logs | Narrow projection function and built-in templates with allowlisted variables; typed renderer; no raw payload/internal tables exposed; tests seed distinctive markers and assert absence in adapter capture/logs/audit/attempts |
| Provider credentials/PII in browser/logs/audit/errors | Provider keys future server-only; initial scope has no provider keys; logs only IDs/status/error codes; no raw recipient/body/token/error detail; attempt rows store safe codes only |
| Unauthorised enabling/settings change creates unintended notification side effects | Default disabled; settings changes require authenticated operator `commerce.notification.operate`, active membership/tenant/business scope, audited; no public/storefront permission to change settings |
| Notification intent persistence failure silently loses notice | Transactional fail-closed/rollback semantics in §2; invariant tested with injected failure; no order commit without required intent when enabled |
| Migration/admin misconfiguration | Disposable fresh/upgrade/rerun with non-superuser admin like 0035; explicit ACL reconciliation; owner-controlled backup/preflight/postflight; migration not applied in this proposal |

### 4.3 Tenant-context restoration model

- **Request path:** existing authenticated/storefront runners establish tenant/storefront/user context already used by RLS/SC-ORD. `bomi.commerce_enqueue_notification_intent` verifies that the referenced order/event belongs to that current tenant and either the current storefront (public order path, matching `bomi.current_storefront_id()`) or an active operator with permitted business/tenant access; it never accepts a caller-supplied tenant override. Disabling/enabling/admin/opt-out functions similarly verify current tenant/storefront/actor context through existing RLS helper functions.
- **Worker path:** the worker does **not** set or trust `bomi.current_tenant_id()` or any custom GUC for authorization. Its cross-tenant reach is limited to the SECURITY DEFINER worker-function allowlist (§5.2: reap, claim, context, opt-out token registration, send authorization, result recording) owned by the restricted notification owner role. `notification_claim_due` returns only `(notification_id, lease_token, attempt_no)` — no tenant ID or PII. Subsequent `notification_get_context`/`notification_authorize_send`/`notification_record_result` take only `notification_id` + `lease_token`; inside the owner function the stored `tenant_id`/`storefront_id`/`order_id` is read from the notification row and every subsequent query joins/filters on that derived tenant. Tenant IDs passed in messages/payload/arguments are never trusted.
- **No generic session restoration:** the worker never runs as `bomi_app` or with broad table privileges. It cannot query `commerce_orders`, `commerce_order_events`, `commerce_customers`, `commerce_storefronts`, `audit_events` or notification tables directly. If a future worker uses a tenant-scoped connection, the same functions remain the authorization boundary; optional internal GUCs are not authorisation inputs.
- **Audit context:** system audit inserts performed inside owner functions use the derived tenant and null actor, with `actor_type=system`/event code only in payload; operator/customer opt-out audit uses current actor/storefront context and tenant-bound row. No raw recipient/token/body/notes in audit.

### 4.4 Lease, crash and concurrency recovery design

- Claim transaction (`notification_claim_due(batch_size, lease_seconds)`): bounds batch 1–100, lease configurable e.g. 60–900 seconds (must exceed adapter timeout + margin; default proposal 120s, owner decision); selects rows `status IN ('queued','retry_scheduled') AND next_attempt_at <= now_utc()` plus expired `processing` rows eligible for reclaim, using `FOR UPDATE SKIP LOCKED`; for each sets `status='processing'`, new random `lease_token`, `lease_expires_at=now()+lease`, `attempt_count=attempt_count+1`, returns id/token/attempt no. The lease token is stored hashed or as random UUID (compare inside function); it is not exposed to customer/browser.
- Reaper (`notification_reap_expired(batch_size)`): locks expired `processing` rows; if `attempt_count >= max_attempts`, transitions to `dead_letter` with safe reason `lease_expired_attempts_exhausted`, appends attempt/recovery record and audit; otherwise transitions to `retry_scheduled` with `next_attempt_at=now()` (or policy backoff) and records safe `lease_expired` attempt evidence. Exhausted rows are never reclaimed infinitely.
- Worker processing does **not** hold a DB transaction open during adapter send: claim commit → `get_context`/`authorize_send` transactions → mock adapter call → `record_result` transaction. Lease covers the adapter timeout; worker must stop sending if lease could expire.
- `record_result` validates lease token and non-expired lease and state `processing` under row lock. If the lease expired/reaped/reclaimed first, result is rejected as stale and no state overwrite occurs; the row remains governed by the new owner. This prevents lost updates but cannot recall a send already performed by the old worker → duplicate risk (§3).
- Crash cases:
  - Crash before provider send/after claim: lease expires; reaper returns to retry (attempt already counted); later worker sends once (subject to attempts).
  - Crash after provider accepted but before `record_result`: lease expires and retry can send a duplicate; provider idempotency key/duplicate-risk disclosure applies; operator sees attempt history/recovery.
  - Crash during result transaction: rollback; same as above; no partial status.
  - Crash after result commit: state/attempt/audit durable; no replay unless operator requeue.
- Concurrency: two workers race for same row → `SKIP LOCKED`/row lock means one claim wins; active lease prevents second claim; expired-lease reclaim can overlap a slow old worker → old result rejected and duplicate send risk bounded by lease/timeout/provider idempotency key. Reaper vs result race resolved by row lock; exactly one transition commits.
- Worker runtime (initial scope): service-side loop using `DATABASE_URL_NOTIFICATION_WORKER`; if absent, logs safe skip (`worker.notification_skipped`, reason `worker_database_not_configured`) and sends/claims nothing; default disabled; deployment invocation mode (same API service with flag vs separate process) remains owner decision (§14). No dependency on pgmq activation in initial scope; dedicated notification tables/functions implement the queue semantics without changing generic outbox primitives.

---

## 5. Database role, function and privilege matrix (refinements 2 and 9)

### 5.1 Proposed roles

| Role (indicative name) | Attributes | Purpose | Memberships |
| --- | --- | --- | --- |
| `bomi_notification_owner` | NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT, **BYPASSRLS** | Owns SECURITY DEFINER notification functions; has only explicit minimal table/column privileges | No login/app members (except migration admin during apply like 0035) |
| `bomi_notification_worker` | NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT, NOBYPASSRLS | Caller group for worker functions: USAGE on schema `bomi`, EXECUTE on worker-function allowlist only; **no table privileges** | No members except owner-created worker login |
| `bomi_notification_worker_login` (owner-created separately, not by migration) | LOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT, NOBYPASSRLS | Worker connection identity via `DATABASE_URL_NOTIFICATION_WORKER`; must `SET LOCAL ROLE bomi_notification_worker` per transaction | Member of `bomi_notification_worker` ONLY; not member of owner/app; no direct table/function/user privileges of its own |
| `bomi_app` (existing) | Existing request runtime role | Enqueue function, operator functions, storefront opt-out, redacted read via RLS | No membership in owner/worker roles; EXECUTE only on named app functions; SELECT only on notification tables with RLS |
| `bomi_login`, `anon`, `authenticated`, `service_role` | Existing roles | None for SC-NOT objects | No SC-NOT grants, no memberships; explicit revoke |

- As with migration 0035, the migration admin requires privileges to create/own roles/objects and set role for ownership transfer; migration will fail closed if pre-existing roles have unsafe attributes; ACL reconciliation removes unexpected/PUBLIC/legacy grants; exact admin prerequisite/rerun semantics must be disposable-verified (including non-superuser admin).
- `bomi` schema runtime access retains only least needed `USAGE`; no runtime role gets schema `CREATE`; owner gets USAGE only; temporary schema `CREATE` for migration/ownership transfer revoked immediately.

### 5.2 Proposed functions and EXECUTE allowlist

All functions are SECURITY DEFINER, owned by `bomi_notification_owner`, `SET search_path = pg_catalog`, schema-qualified, and have `REVOKE ALL ... FROM PUBLIC` plus explicit ACL reconciliation. None accepts a trusted tenant or raw recipient/body as an authorization argument.

| Function (indicative) | Caller/EXECUTE grantee | Inputs → output | Purpose / enforced checks |
| --- | --- | --- | --- |
| `bomi.commerce_enqueue_notification_intent(order_id uuid, order_event_id uuid, event_code text)` | `bomi_app` only | Ids/code → void or count | Called in existing order transaction; verifies current tenant/storefront or operator authority, order/event relationship, customer-safe event allowlist, enabled settings/channel mapping; inserts idempotent intent row(s); computes masked recipient from order contact without storing raw contact; records no-provider action. Raises on failure → caller transaction rollback (§2). Internal events return without inserts. |
| `bomi.notification_operator_set_settings(storefront_id uuid, enabled boolean, email_enabled boolean, sms_enabled boolean)` | `bomi_app` only | Settings → safe row | Checks active member/current tenant/business + `commerce.notification.operate`; validates built-in configuration; sets default-off setting; audit. |
| `bomi.notification_operator_requeue(notification_id uuid)` | `bomi_app` only | Id → safe status | Checks permission operate + tenant/business scope; row lock; only `failed`/`dead_letter` and not suppressed/opt-out/permanent-invalid; enforces max requeue count; resets retry budget policy; audit. |
| `bomi.notification_operator_cancel(notification_id uuid)` | `bomi_app` only | Id → safe status | Checks permission operate/scope; only `queued`/`retry_scheduled`/`processing` with policy (not already sent); audit. |
| `bomi.notification_operator_set_preference(...)` | `bomi_app` only | storefront/customer/channel/category/opted_out → safe row | Checks permission operate/scope; updates preference table only (not marketing consent/legal record); audit. |
| `bomi.notification_operator_manage_suppression(...)` | `bomi_app` only | channel/recipient_hash/masked/reason/action → safe row | Checks permission operate/scope; adds manual suppression or revokes manual suppression with policy rules; rejects setting/clearing hard bounce/complaint outside policy; audit. Recipient hash computed server-side; raw contact not passed/stored. |
| `bomi.storefront_notification_opt_out(token_hash text)` | `bomi_app` only | Token hash → safe result | Called from storefront BFF with storefront credential context; the server computes SHA-256 of the raw 256-bit random token before the call so raw token never enters DB/logs; rate-limited via existing storefront limiter; matches tenant/storefront/purpose/expiry/unused/revoked; records transactional preference and/or policy-defined legal opt-out; marks token used; audit; never returns customer/order data; never changes marketing consent. |
| `bomi.notification_reap_expired(batch_size integer)` | `bomi_notification_worker` only | Batch → count | Bounded 1–100; recovers expired processing leases: retry or dead-letter per attempt limit; appends attempt/audit. |
| `bomi.notification_claim_due(batch_size integer, lease_seconds integer)` | `bomi_notification_worker` only | Batch/lease bounded → rows `(notification_id uuid, lease_token uuid, attempt_no integer)` | Claims due eligible rows with `FOR UPDATE SKIP LOCKED`, increments attempt_count, sets processing/lease; returns no tenant/PII. |
| `bomi.notification_get_context(notification_id uuid, lease_token uuid)` | `bomi_notification_worker` only | Lease → minimal allowlisted fields + channel + raw recipient for selected channel only | Validates active lease/not expired/state; derives tenant from row; returns only §8.2 allowlisted context (no internal notes/operator/guest credentials). |
| `bomi.notification_register_opt_out_token(notification_id uuid, lease_token uuid, token_hash text, expires_at timestamptz)` | `bomi_notification_worker` only | Lease + token hash/expiry → void/id | Validates active lease; inserts hashed single-purpose token bound to derived tenant/storefront/customer/channel/category; bounds expiry; no raw token stored/logged. |
| `bomi.notification_authorize_send(notification_id uuid, lease_token uuid, recipient_hash text)` | `bomi_notification_worker` only | Lease + keyed HMAC hash → `{allowed, reason_code}` | Validates active lease; re-checks settings/consent/legal opt-out/preferences/provider suppression at send time using derived tenant/row; validates hash format; if blocked records suppressed and attempt/audit atomically and returns allowed=false (no retry); if allowed returns allowed=true (worker then sends). |
| `bomi.notification_record_result(notification_id uuid, lease_token uuid, outcome text, provider_message_id text, error_code text, retry_after_seconds integer)` | `bomi_notification_worker` only | Lease + allowlisted outcome/code → safe status | Validates active/non-expired lease and processing state under row lock; rejects stale lease; allowlists outcomes (`accepted`, `transient_failure`, `permanent_failure`, `outcome_unknown`); appends attempt, computes bounded backoff/dead-letter, stores only safe error code/provider ID, audit; no raw PII/error text/body accepted. |
| Internal audit helper (not externally granted; invoked inside owner functions) | owner only (no app/worker EXECUTE) | Derived tenant + safe action/payload | Inserts append-only `audit_events` row with system/operator context derived internally; payload allowlist only; no raw PII/token/body/notes. |

- Worker role **cannot** execute enqueue, operator or opt-out functions; `bomi_app` **cannot** execute any worker function/reap/claim/context/register/authorize/record. Initial scope includes only the above functions; no template write functions, no test-send function, no provider webhook function.
- All argument validation bounds (batch, lease, expiry, token hash/recipient hash hex length/format, outcome/code allowlists) enforced inside functions; NULL/invalid raises validation error (`23514`/`22023` mapping safe API error). No raw error detail returned.

### 5.3 Table/column privilege matrix (proposed migration)

| Object | `bomi_notification_owner` | `bomi_notification_worker` / login | `bomi_app` | Others/PUBLIC |
| --- | --- | --- | --- | --- |
| New notification tables (`commerce_notification_settings`, `commerce_notifications`, `commerce_notification_attempts`, `commerce_notification_preferences`, `commerce_notification_suppressions`, `commerce_notification_opt_out_tokens`) | `SELECT, INSERT, UPDATE` only (no DELETE/TRUNCATE/REFERENCES/TRIGGER); attempts table append-only (INSERT/SELECT only where function flow needs; no UPDATE/DELETE grant in practice) | **none** (direct table access denied) | `SELECT` only (RLS operator read policy); no INSERT/UPDATE/DELETE | none; PUBLIC revoked |
| `audit_events` | `INSERT` only on allowlisted columns (`tenant_id, actor_user_account_id, action, object_type, object_id, payload`); no SELECT/UPDATE/DELETE | none | existing app audit grants unchanged (existing SC-ORD/SC-INT behavior unchanged) | existing unchanged except no new grants |
| `commerce_orders` | column-level `SELECT` only on minimal projection columns (`id, tenant_id, storefront_id, business_id, customer_id, public_reference, status, fulfilment_method, contact_email, contact_phone`) | none | existing grants unchanged; no new direct notification access | none new |
| `commerce_order_events` | column-level `SELECT` only on (`id, tenant_id, order_id, event_type`); **no `payload`/actor/notes** | none | existing unchanged | none new |
| `commerce_customers` | column-level `SELECT` only on (`id, tenant_id, email, phone, status` if needed for recipient/preferences; minimal approved subset) | none | existing unchanged | none new |
| `commerce_storefronts` | column-level `SELECT` only on (`id, tenant_id, business_id, name, slug, public_config` — extraction to approved support/brand keys; no credentials/secrets) | none | existing unchanged | none new |
| `businesses` (display name only if needed) | column-level `SELECT` on approved display-name identifier only | none | existing unchanged | none new |
| `commerce_permission_grants`, `permissions`, `tenant_memberships` | minimal `SELECT` columns/functions needed for operator permission/active-membership validation, reviewed at migration time (or existing helper functions with controlled EXECUTE) | none | existing unchanged | none new |
| Schema `bomi` | `USAGE` only (temporary `CREATE` revoked after migration/ownership) | `USAGE` only | existing `USAGE`; no CREATE | PUBLIC no CREATE; define explicit schema hardening if needed |

- Explicitly **not** grantable to the owner role: `commerce_orders.guest_access_token_hash`, `guest_access_token_expires_at`, `request_fingerprint`, `idempotency_key`, delivery address (unless approved public fields later — not initial), totals/card data, `commerce_order_events.payload`, operator assignment/user-account tables, credentials/keys, evidence tables, other modules, DELETE on any notification table, UPDATE/INSERT on orders/order_events/customers/storefronts. The migration review verifies column-level grants; functions never query excluded columns. If PostgreSQL column-level grants are inconsistent with a needed helper join, use a minimal dedicated view/function instead of widening table grants, subject to disposable proof.
- RLS: ENABLE + FORCE on every new tenant table. `bomi_app` SELECT policies require active membership, `tenant_id = bomi.current_tenant_id()`, and exact `commerce.notification.read` business/tenant grant (via existing commerce grant schema); public/storefront context has no SELECT policy. All mutations go through the named functions (EXECUTE) whose owner role has no broad RLS bypass beyond its explicit table/column privileges; audit/attempt writes are function-internal. No DELETE grants/policies.
- Migration ACL reconciliation: explicit `REVOKE ALL` from PUBLIC and every runtime/legacy role on all new functions/tables; grant only matrix above; assert in migration/tests that unexpected existing grants (including simulated legacy `bomi_login` grants) are removed; service role/authenticator not granted; no `ALTER DEFAULT PRIVILEGES` surprises.

---

## 6. Revised data model, migration and retention (refinement 4/8 support)

### 6.1 Proposed initial tables (additive; no template or webhook table initially)

| Table (indicative) | Purpose / key fields | Important constraints |
| --- | --- | --- |
| `commerce_notification_settings` | per tenant/storefront: `enabled` default false; when enabled, `email_enabled` default true and `sms_enabled` default false initially (mock SMS interface can be enabled for tests/owner decision §14); `updated_by/at` | unique `(tenant_id, storefront_id)`; FK tenant/storefront; RLS FORCE; check non-null booleans |
| `commerce_notifications` | intent and delivery state: id, tenant_id, storefront_id, business_id, order_id, order_event_id, customer_id nullable, event_code, channel (`email`/`sms`), status, unique idempotency key `(tenant_id, order_id, order_event_id, event_code, channel)`, recipient_masked (no raw recipient), built-in template code/version, attempt_count, max_attempts, requeue_count, next_attempt_at, lease_id/token hash, lease_expires_at, provider_message_id, safe_error_code, suppressed_reason, cancelled/sent/dead-letter timestamps, created_at/updated_at | FK tenant-scoped to orders/storefronts/events/customers; checks status/channel/event allowlist; no raw recipient/body/notes/token; indexes due/claim, tenant/storefront/order/status; no DELETE |
| `commerce_notification_attempts` | append-only evidence: id, tenant_id, notification_id, attempt_no, outcome/status, provider_message_id, error_code, retry_after/next_attempt, started_at/finished_at | unique `(notification_id, attempt_no)`; FK tenant/notification; no raw body/recipient/error text; append-only; INSERT/SELECT only; no UPDATE/DELETE grants |
| `commerce_notification_preferences` | transactional preference per tenant/storefront/customer/channel/category (`order_status`), `opted_out`, source (`customer_link`/`operator`/policy), updated_at/by | unique active key; separate from legal consent/marketing; FK tenant/storefront/customer; no raw token |
| `commerce_notification_suppressions` | provider/manual suppression per tenant/channel/`recipient_hash` (keyed HMAC), `recipient_masked`, `reason` (`hard_bounce`/`complaint`/`manual`), `status active/revoked`, metadata | unique active `(tenant_id, channel, recipient_hash)`; no raw recipient; reasons separated from preference/legal opt-out; revoke status not DELETE |
| `commerce_notification_opt_out_tokens` | hashed single-purpose token: tenant/storefront/customer/channel/category/purpose, token_hash unique, expires_at, used_at, revoked_at, created_at | no raw token; bounds expiry; token hash indexed unique; no DELETE; audit on consume/reject |
| Existing `commerce_consents` / `commerce_policy_versions` | **legal opt-out / consent evidence remains here** (withdrawn consent updates/records per existing model, policy version/time/evidence) | Not replaced by preferences; marketing consent remains separate; no SC-NOT marketing use/creation |

- Built-in templates are code/config, not DB rows; no `notification_templates` table in initial migration. No webhook table in initial scope (real provider deferred).

### 6.2 Proposed migration files (not created/applied)

With current head `0035`: proposed future standard `database/migrations/0036_storefront_notifications.sql`, `database/functions/006_storefront_notifications.sql`, `database/policies/031_storefront_notifications_rls.sql` (numbers confirmed at implementation start; do not edit existing files/0035). Permissions seed (`commerce.notification.read`, `commerce.notification.operate`) only if owner approves codes in §14, in the same additive migration or a separately approved seed; no permission grants/role templates automatically created.
- Migration must include explicit object privileges/ACL reconciliation, role prerequisite validation/fail-closed attributes, schema/function hardening, RLS/FORCE policies, indexes/constraints, comments/security notes; no changes to existing accepted tables/columns/functions/policies except additive permission rows if approved.
- Verification: disposable PostgreSQL fresh-from-baseline-through-0035+SC-NOT and upgrade-from-0035 paths; idempotent rerun where appropriate; non-superuser migration admin prerequisites analyzed/tested like 0035; hosted apply only after separate owner authorisation with backup/preflight/postflight and migration register update.
- Rollback/disable: feature disabled by default; additive tables/functions left inert if service disabled; no destructive down migration; documented owner-controlled restore/backup path.

### 6.3 Data minimisation and retention requirements

- New notification tables store **no raw recipient contact, no rendered subject/body, no raw provider error message, no tokens, no internal notes/reasons/operator identities, no guest token/hash**. `recipient_masked` shows a redacted label in admin; recipient suppression matching uses keyed HMAC (`NOTIFICATION_RECIPIENT_HASH_SECRET`, server-only) with masked hint only. Existing order/customer tables remain source of truth for contact fields; worker gets raw contact for a leased notification only in memory for adapter send; never logs/persists it except existing source tables.
- Adapter/mock capture must not write raw recipient/body to server logs, files or database; tests use in-memory capture only; failure codes are bounded safe enums/diagnostic codes; `provider_message_id` is opaque provider reference only (server/db access restricted; not shown raw in customer-facing output; admin may show safe reference).
- Attempt history and audit are append-only; no DELETE grants; retention periods for notification rows, attempts, preferences, suppressions and opt-out tokens are owner/legal decisions (OD-17). No automatic retention cleanup in initial scope; future cleanup via separate approved maintenance design. Customer anonymisation/block: preparation/authorize/send must suppress notifications for anonymised/disabled/blocked customers (as policy approved) and never re-contact; historical minimal records remain subject to retention decision. Audit/legal retention preserved.

---

## 7. Transactional preferences, legal opt-out, provider suppression and marketing consent (refinement 4)

These are **four distinct concepts**, stored/evaluated separately and never conflated:

| Concept | Storage | Who/what sets it | Effect on SC-NOT | Clearing/changes |
| --- | --- | --- | --- | --- |
| **Transactional notification preference** | `notification_preferences` (per tenant/storefront/customer/channel/category `order_status`) | Customer via signed opt-out/preference flow or operator with `commerce.notification.operate`; source recorded | When opted out for channel/category, suppress that channel at enqueue/prepare (visible `suppressed` reason `preference_opt_out`, no retry) | Customer/operator may change preference per policy; updates audited; does not alter legal consent or marketing consent |
| **Legal opt-out / consent withdrawal** | Existing `commerce_consents` + `commerce_policy_versions` / audit evidence; optionally policy-classification flag approved by owner/legal | Customer exercising legal/consent withdrawal under approved policy; operator never fabricated; evidence/version/time recorded | Evaluated per owner-approved legal policy (e.g., if transactional messaging requires notice/consent basis, withdrawal blocks affected sends; legal opt-out takes precedence and suppresses; if legal notices remain required, policy explicitly defines). Never inferred from or written as marketing consent | Append/withdrawal history per existing consent model/policy; not silently overwritten; audit; legal scope owner decision (§14) |
| **Provider suppression** | `notification_suppressions` keyed by tenant/channel/keyed-HMAC recipient hash + masked hint; reasons `hard_bounce`/`complaint`/`manual` | Provider bounce/complaint (deferred real-provider phase), or operator manual suppression via `commerce.notification.operate` | Hard bounce/complaint/manual suppression always blocks send at prepare/authorize (visible `suppressed` reason `provider_suppression`); overrides preference changes and cannot be bypassed by requeue; manual suppression may be revoked by authorised operator with audit; hard bounce/complaint revocation only under explicit owner-approved policy | Status active/revoked (no DELETE); provider evidence deferred; separate from preference/legal/marketing |
| **Marketing consent** | Existing `commerce_consents` `consent_type='marketing'` (and policy versions) | Existing SC-CUS/customer flow only; SC-NOT does not collect/modify it | **Never used to authorize transactional order notifications; SC-NOT sends no marketing messages.** Absence/withdrawal/grant of marketing consent neither blocks nor enables SC-NOT order-status notifications; opt-out flow never mutates marketing consent | Owned by SC-CUS/marketing (excluded); no SC-NOT writes |

- **Evaluation precedence at enqueue/prepare/authorize:** storefront/channel/event enabled → recipient exists for channel → legal-policy check (including legal opt-out) → transactional preference → provider/manual suppression → built-in template available. Any block results in `suppressed` with safe reason code, no retry; suppression/opt-out checks are re-evaluated at send time (after enqueue) so queued notifications cannot bypass a later opt-out/suppression.
- **Signed opt-out flow (initial, mock simulation):** opaque 256-bit random token generated by worker/service, only SHA-256 token hash stored; bound to tenant/storefront/customer/channel/category/purpose, expiry (bounded), single-use, revocable; URL uses storefront route `/store/<slug>/notifications/opt-out?token=...` served with `Referrer-Policy: no-referrer`, no external assets/analytics, server-side validation then explicit POST confirmation; rate-limited via existing storefront limiter; no raw token in logs/audit/DB after consumption; actions audited. It records the approved transactional preference and/or legal opt-out per §14 decision; never returns order/customer data; replay/expired/wrong storefront/wrong tenant rejected safely.
- **Doubles as a test path:** initial mock email adapter captures the rendered opt-out URL in test memory only so local/disposable/controlled tests can exercise customer opt-out; no real transmission. Operator UI can also view/manage preferences/suppression per permission for support, masked only.

---

## 8. Built-in templates, minimal customer-safe projection and tracking boundary (refinements 5, 6, 8)

### 8.1 Built-in templates only (initial)

- Initial templates are built-in, compiled/versioned server code (for example version string `builtin-1`), approved copy required from owner before implementation; **no tenant-editable template table/API/UI**; no template preview with arbitrary input editing, no template write permission, no real test-send endpoint/button. Defer tenant template editing and real test sends to a separate future owner decision/package.
- Initial built-in email templates cover order-status events for email; mock SMS interface/templates may share same allowlisted status copy (minimal single-message text) for interface/testing only — **no real SMS provider**. Events: order received (`order_placed`), confirmed, preparing, ready, dispatched/out for delivery, completed, cancelled, rejected (customer-safe wording and no internal reason). Internal/assignment events never map to templates. Payment notification templates are not built (SC-PAY excluded).
- Template set/version recorded on each notification row (`template_code`, `template_version`, e.g., `order_status_email_v1`) for audit; future built-in copy update increments version; no edit of historical rows. Templates are selected by fixed event/channel mapping; no admin-supplied templates/HTML/expressions; subject/body/text built server-side with escaping for HTML/text, CRLF/header injection prevention, no raw user input in headers/URLs. Built-in variables strictly allowlisted; unknown tokens fail compile/test.
- Preview in admin is read-only rendered sample using synthetic/static sample context (`Sample order ORD-…`), clearly labelled preview/no message sent; generated from same code path, no arbitrary recipient input, no provider call.

### 8.2 Minimal customer-safe projection (exact allowlist)

`bomi.notification_get_context` returns only the following for one leased notification; all other data is unreachable through notification functions:

| Allowed field | Source (via owner's minimal column grants) | Intended use |
| --- | --- | --- |
| `notification_id` (internal correlation; not inserted into message body) | notification row | Worker correlation/logging (UUID only; not customer-facing) |
| `event_code`, `channel`, `template_code`, `template_version` | notification row | Fixed built-in template selection |
| `order_public_reference` | `commerce_orders.public_reference` (validated pattern `^ORD-[A-F0-9]{8,16}$`) | Customer-facing reference/tracking URL |
| `storefront_display_name`, `storefront_slug` | `commerce_storefronts.name`, `slug` | Branding and safe tracking link construction |
| `support_contact` | allowlisted keys from `commerce_storefronts.public_config` only (e.g., public support email/phone if configured and owner-approved) | Footer/help text |
| `recipient_address` (single selected channel only), `recipient_masked` | `commerce_orders.contact_email` if channel=email, or `contact_phone` if channel=sms (fallback customer contact only if owner approves; not default) | Adapter send / masked display; raw never stored/logged |

**Explicitly excluded from the projection and from templates/audit/logs/attempts:** `commerce_order_events.payload` (contains operator reason/from/to/internal context), any internal note/reason/cancellation explanation, operator/assignee user IDs/names/emails, customer full name/address unless separately privacy-approved (not initial), internal UUIDs except notification correlation in logs (never rendered), `guest_access_token_hash`, guest token/expiry, `request_fingerprint`, `idempotency_key`, quote/line internal ids, delivery address/internal zone/slot coordinates, payment data, audit payloads, credential notes, database/tenant identifiers in customer copy. Collection/delivery instructions/address are not in initial built-in projection; if later approved they require explicit projection/template/privacy change.

### 8.3 Proof boundary (design-level and test-enforced)

- The owner role's **column-level SELECT grants exclude** sensitive columns (`commerce_order_events.payload`, guest token hash/expiry, request fingerprint, idempotency key, etc.); its functions do not query them. Disposable adversarial tests attempt direct column SELECT and function return inspection and must fail/omit.
- Built-in renderer accepts only the typed context above and fixed template definitions; no JSON blob/pass-through/internal table read; escaping + URL construction server-side; worker never reads order/event tables directly.
- Required proof tests (§11.3) seed unique marker strings in every excluded source (order event reason/notes, operator identity, guest token/hash, customer full name/email, internal IDs, audit payload), run every event/channel through mock adapter capture, and assert none of the markers or hash/token values appear in rendered subject/body/text, notification/attempt rows, audit payloads, structured logs or API responses. Template allowlist tests reject unknown placeholders; API tests assert masked recipient/no raw PII.

### 8.4 Tracking link boundary (Option A only; Option B deferred)

- Existing SC-ORD guest tracking remains **unchanged**: guest access token is returned at order placement and stored in HttpOnly cookie via BFF; tracking page `/store/<slug>?view=tracking&reference=<public_reference>` requires that cookie. SC-NOT does **not** modify guest tracking tokens, cookie flow, `/orders/[reference]` redirect or SC-ORD code.
- Initial built-in messages may include only a safe customer link constructed server-side from storefront slug + public reference: `/store/<slug>?view=tracking&reference=ORD-…` (reference-only, no guest token/hash/customer identifier in URL). This relies on the existing cookie; cross-device tracking limitation is explicitly documented to operators/owner. Initial scope does not promise cross-device tracking; if cookie absent, existing tracking page explains/asks for confirmation link/token as today.
- **Tracking-link Option B** (purpose-limited scoped tracking-token exchange or any change to guest tracking) requires a **separately reviewed SC-ORD change**, contract/security/privacy review, additive SC-ORD/SC-NOT coordination and owner approval; it is explicitly deferred and must not be implemented incidentally in SC-NOT. Option C/manual entry also not changed in initial scope.

---

## 9. Revised permissions, API and UI scope (refinements 6, 7, 8)

### 9.1 Permissions (proposed initial; owner approval before seeding)

| Proposed code | Initial purpose | Scope enforcement |
| --- | --- | --- |
| `commerce.notification.read` | Read redacted notification list/detail/attempt history/settings/preferences/suppressions and read-only built-in template catalogue | Active member, selected tenant, exact commerce grant at tenant or business scope for storefront (existing commerce grant model; no self-grant) |
| `commerce.notification.operate` | Change storefront notification settings (enable/disable/channels), retry/requeue/cancel eligible notifications, manage manual preferences/suppressions | Active member, selected tenant, exact commerce grant at tenant/business scope, matching storefront business; every action audited |

- No `commerce.notification.template.write` permission in initial scope (tenant template editing deferred). No test-send permission (feature deferred). Customer opt-out uses signed token/storefront context, not operator permission. Permission grants/role mappings remain owner decisions (§14); no seeds/grants created now. Existing `commerce_permission_grants` table/trigger supports `commerce.%` codes; migration review verifies scope semantics.

### 9.2 Initial API contracts (no implementation now; Zod/OpenAPI/DTO parity later)

Authenticated operator routes under existing `/api/v1/commerce` family (`AuthGuard`, `AuthorisedRequestRunner`, permission checks, RLS):

| Method/path (indicative) | Purpose | Permission | Notes |
| --- | --- | --- | --- |
| `GET /api/v1/commerce/notifications` | Redacted list: filters storefrontId, orderReference/orderId, eventType, channel, status, date range, limit/offset | read | Masked recipient only; no raw PII/body/internal notes; safe error/status fields |
| `GET /api/v1/commerce/notifications/:id` | Redacted detail + attempts + built-in template code/version + audit references | read | Tenant/business scoped; no secrets/raw contact/internal data |
| `POST /api/v1/commerce/notifications/:id/retry` | Requeue eligible failed/dead-letter row within cap | operate | Audited; conflict safe code if not retryable; never bypasses suppression/opt-out |
| `POST /api/v1/commerce/notifications/:id/cancel` | Cancel queued/retry row | operate | Audited; conflict if not cancellable; sent/terminal immutable |
| `GET/PUT /api/v1/commerce/notifications/settings?storefrontId=` | Read/update enable + channel settings (default false; built-in validation) | read/operate | Toggle audited; rejects invalid config; no provider secret data |
| `GET /api/v1/commerce/notifications/preferences?storefrontId=&orderReference=|customerId=`; `PUT .../preferences` | Read/manage transactional preference redacted | read/operate | Does not alter legal/marketing consent; audited on write |
| `GET /api/v1/commerce/notifications/suppressions?storefrontId=`; `POST .../suppressions`; `POST .../suppressions/:id/revoke` | Read/add manual suppression; revoke manual per policy | read/operate | Masked display/hash only; no raw address; audited |
| `GET /api/v1/commerce/notifications/templates` | Read-only built-in template catalogue + static sample preview metadata | read | No create/update/publish/retire/test-send endpoints in initial scope |

Public/customer opt-out: storefront web route `/store/[slug]/notifications/opt-out?token=...` (GET shows confirmation page with `Referrer-Policy: no-referrer`, no external assets; POST triggers server-side BFF call to `POST /api/v1/storefront/notifications/opt-out` with storefront credential signing and opaque token body). API validates token via `bomi.storefront_notification_opt_out`; returns safe result; no operator JWT/customer login; rate-limited; no customer/order data. No provider webhook endpoint in initial scope (real provider deferred); no `POST .../test` endpoint (deferred); no template CRUD endpoints; no request can pass raw template HTML/Python/etc.

Error codes: existing `validation_failed`, `permission_denied`, `tenant_not_authorised`, `notification_not_found`, `notification_not_retryable`, `notification_not_cancellable`, `notification_setting_invalid`, plus opt-out safe invalid/expired codes; no raw DB/provider/PII messages. OpenAPI/Zod/DTO parity tests required.

### 9.3 Revised UI scope (initial)

- Storefront workspace `Notifications` tab `/storefront/[id]/notifications` (existing workspace shell/subnav):
  - Settings card: notifications enabled toggle (default off), email/SMS mock channel toggles, clear banner showing provider mode `mock only — no real messages sent` / worker not configured warning; permission-aware disabled state; confirmation and audit.
  - Delivery log/list + detail with status/attempts/safe errors/masked recipient/built-in template version, filters, empty/loading/error/permission-denied states; retry/cancel actions with confirmation where eligible.
  - Preferences/suppressions management (masked, manual add/revoke policy, audited) permission-aware.
  - Read-only built-in template catalogue/preview with sample data and "Built-in templates only — editing and testing deferred"; no edit/publish/test-send controls.
  - Responsive 390/768/1280, accessible, no overflow; server-side permission checks; no provider/secret/fake-send behavior.
- Customer opt-out page: storefront-branded minimal confirmation/success/already/expired/invalid states; no order details; no token in logs/analytics/Referer; accessible/responsive; POST confirmation for state change.
- No tenant template editor, no provider test-send UI, no webhook UI, no marketing UI in initial scope.

---

## 10. Revised package sequence (reconciles old H1–H6; refinement 10)

| Step | Name | Initial scope? | Deliverables / gates |
| --- | --- | --- | --- |
| **H0** | Owner decisions and contract lock | Precondition | Record remaining decisions in §14; approve built-in copy/legal-policy mapping, permissions, worker deployment/env secret ownership, retention/opt-out semantics; explicit implementation authorisation; no code until recorded |
| **H1** | Data/security foundation | **Initial authorised scope** | Additive proposed migration `0036`/functions `006`/policy `031` (numbers confirmed at start): tables without template/webhook tables; settings; roles/owner/worker/caller, explicit ACLs, RLS/FORCE, enqueue/operator/opt-out/worker functions, permission codes only if approved; disposable fresh/upgrade/rerun + adversarial tests; **no hosted apply** |
| **H2** | Order capture, built-in templates, lifecycle, consent/preferences/suppression, audit, mock adapters | **Initial authorised scope** | Transactional order hook via restricted enqueue function; fail-closed failure semantics; built-in templates + typed renderer/projection; state machine/retry/lease/dead-letter/requeue; transactional preference + legal opt-out + provider suppression separation; mock email adapter + mock SMS interface (no real sends/provider); redacted audit/attempts; idempotency tests |
| **H3** | Worker runtime, operator API/UI, customer opt-out flow | **Initial authorised scope** | Worker loop using `DATABASE_URL_NOTIFICATION_WORKER`/safe skip if unset; claim/reap/context/authorize/record integration; operator API/contracts/OpenAPI; storefront notifications workspace UI with settings/log/detail/prefs/suppressions/read-only templates; signed opt-out page; permission/RLS/Playwright tests; docs updates |
| **H4** | Local verification and owner acceptance (initial scope) | **Initial authorised scope** | `pnpm typecheck`, build, ESLint, Prettier, Jest, disposable PostgreSQL adversarial suite, Playwright/mock tests all pass; evidence/limitations/registers reconciled; owner local acceptance; **no hosted mutation** |
| **H5** | Controlled hosted staging verification | **Separate hosted authorization after H4** | With explicit owner authorisation only: backup/preflight/apply migration, deploy code/worker env, synthetic data + mock adapters only; verify RLS/ACL/worker/UI/opt-out/redaction; no real provider/recipient/messages; evidence recorded; hosted fixture retention rules followed |
| **H6** | Deferred expansion gate (separate decisions, not initial scope) | **Deferred** | Separate owner approvals needed for: (a) real provider integration/activation/domain/secrets/costs/webhooks and real send policy; (b) tenant template editing + controlled real test sends; (c) tracking-link Option B with separately reviewed SC-ORD contract/change; (d) payment notifications after SC-PAY exists; (e) retention cleanup automation/provider event retention; (f) SMS real provider. Each requires new review/authorisation; not implied by initial SC-NOT acceptance |

Old proposal H1–H4 foundation/domain/worker/API remain as revised H1–H3; old H5 staging becomes H5 (separate); old H6 provider activation moves to deferred H6 sub-item (a). No provider activation, real sending, template editing, payment events or tracking Option B is in initial scope.

---

## 11. Testing, acceptance gates and detailed disposable PostgreSQL adversarial plan (refinement 9)

### 11.1 Local/unit/API/browser verification (initial)

- **Jest/unit:** built-in template rendering/escaping/header/URL safety/unknown placeholder rejection; state machine transitions; backoff/attempt bounds/requeue/cancel rules; idempotency key derivation; projection allowlist; redaction assertion of all excluded markers; preference/legal/suppression/marketing separation; token hash/expiry/replay; mock email/SMS adapter success/failure/timeout/unknown outcome; worker safe-skip when env missing; no provider real network call.
- **HTTP/contract tests (existing Nest HTTP app/disposable or mocks):** OpenAPI/Zod/DTO parity; permission checks separation; tenant/business scoping; error codes; list/detail redacted; settings validation; requeue/cancel; preferences/suppressions; opt-out endpoint/token; no secret/PII leakage; no template write/test-send routes.
- **Playwright/browser local:** notifications workspace at 390/768/1280 with mock API/disposable/stateful mock; settings toggle default off/banner; log/detail/status/attempts; retry/cancel confirmation; read-only templates preview; permission/empty/error/loading states; opt-out confirm/success/expired/invalid; no horizontal overflow; no provider calls; existing storefront regression suite remains passing.
- **Static/regression:** typecheck/build/ESLint/Prettier/`git diff --check`; existing Jest suite; no changes to SC-ORD order lifecycle/guest tracking except additive failed-closed intent call semantics; no migration edit to 0030–0035; no D Sams/zList changes; bundle scan no secrets.

### 11.2 Acceptance gates

- **G0:** owner records §14 decisions and authorises initial implementation (and later separate hosted authorization).
- **G1 local:** H1–H4 tests/static checks pass; evidence recorded; no hosted mutation.
- **G2 disposable/security:** all §11.3 adversarial tests pass on disposable PostgreSQL 16 fresh+upgrade paths; ACL/SECURITY DEFINER/RLS verified; fail-closed transaction semantics proven.
- **G3 staging (only after separate authorization):** synthetic/mock-only controlled verification per H5; do not claim real provider send/delivery; if no provider, provider delivery remains explicitly untested/deferred. No real customer data/messages.
- **G4 provider activation (deferred H6a):** separate owner approval/cost/legal/domain/secrets/webhooks/real-send smoke; not part of initial SC-NOT acceptance.

### 11.3 Detailed disposable PostgreSQL adversarial test plan (no production/hosted execution)

Use disposable PostgreSQL 16 containers only (same pattern as SC-INT-PRE-01 disposable harness). Run at least:

**A. Migration/role/ACL baseline**
1. Fresh schema through accepted baseline + proposed SC-NOT migration; upgrade from an existing `0035` baseline with synthetic pre-existing data; idempotent rerun feasibility per design; assert new tables RLS + FORCE, constraints/indexes, no changes to accepted objects except approved permission seed.
2. Non-superuser migration admin path (CREATEROLE/BYPASSRLS or precreated roles; schema/table control; SET/INHERIT prerequisites like 0035); superseding role ownership/ACL transfer works; unsafe pre-existing role attributes fail closed; temporary schema CREATE revoked after migration.
3. `bomi_notification_owner`, `bomi_notification_worker` attributes exact; `bomi_notification_worker_login` owner-created may not be created by migration; expected memberships only; app roles not members; PUBLIC/anon/authenticated/service_role/bomi_login have no new grants.
4. Every function SECURITY DEFINER, owner `bomi_notification_owner`, `proconfig`/`search_path=pg_catalog`, schema-qualified; ACL entries exactly owner + intended grantee (no PUBLIC/legacy extra); simulate legacy `bomi_login`/PUBLIC EXECUTE grants and verify migration reconciliation removes them.
5. `bomi_app` cannot EXECUTE any worker function (reap/claim/get_context/register_opt_out_token/authorize_send/record_result) → `42501`; cannot `SET ROLE` to worker/owner/worker login; cannot invoke privileged functions using old custom GUC (e.g., `bomi.media_cleanup`/simulated notification GUC) because no GUC authorization path exists.
6. Worker login without `SET LOCAL ROLE bomi_notification_worker` cannot invoke worker functions (NOINHERIT); after SET LOCAL ROLE can invoke only worker-function allowlist; cannot execute enqueue/operator/opt-out functions; cannot `SET ROLE` owner/app; has no direct table/sequence privileges.
7. Worker caller/worker login direct `SELECT/INSERT/UPDATE/DELETE` on notification tables, `commerce_orders`, `commerce_order_events`, `commerce_customers`, `commerce_storefronts`, `audit_events` all denied; no DELETE/TRUNCATE on new tables for any runtime role; owner role lacks DELETE/TRUNCATE and lacks UPDATE/INSERT on order/order_event/customer/storefront/audit tables except minimal audit INSERT.
8. Column privilege denial: notification owner `SELECT` on excluded columns (`commerce_order_events.payload`, `commerce_orders.guest_access_token_hash`, `guest_access_token_expires_at`, `request_fingerprint`, `idempotency_key`, delivery address) fails `42501`; allowed projection columns succeed; no direct table access by worker.
9. Schema/function argument validation: batch 0/101/NULL, lease 0/too large/NULL, invalid token hash/recipient hash/outcome/code/expiry bounds rejected safely; no state changes.
10. Custom-GUC abuse/tenant spoof: worker function called with arbitrary args cannot cross tenant; passing tenant id not accepted anywhere; a SQL-injection-like text input is treated as data/rejected by validation; search_path manipulation attempt cannot redirect function (no runtime CREATE on schema; search_path fixed).

**B. Order transaction, intent persistence and failure semantics**
1. Disabled storefront (no settings row/default): order create/status transition succeeds, zero notification rows/attempts/audits for notification, existing order/audit behavior unchanged for every allowed status transition.
2. Enabled email-only / mock SMS: order create and each allowed status transition creates exactly expected intent row(s) with correct event/channel/idempotency key/masked recipient, no raw contact/body; internal assignment/unknown events create no intent and never fail.
3. Idempotent order creation: repeated same Idempotency-Key returns same order and does not create duplicate intents; conflicting retry rejected by existing SC-ORD behavior; duplicate event capture retry cannot insert duplicate intent.
4. Atomic rollback proof: in disposable DB install a temporary test trigger/constraint (test-only, removed afterward) that raises on notification intent insert; place order inside real request-style transaction → entire transaction fails/rolls back: no order, order lines, order events, guest customer/consents/audit for that attempt, zero notification rows; API returns safe error. Operator status update under injected failure → status/order event/audit unchanged; retry after removing fault succeeds with one intent. No provider call occurred (mock capture count zero).
5. Failure during enqueue after partial multi-channel writes: verify transaction rollback leaves no partial channel rows/order event inconsistency; both channels present after successful retry; disabled channel creates no row.
6. Settings toggle concurrency/permissions: direct `bomi_app` INSERT/UPDATE on settings denied (must use function); unauthorised/no-permission toggle denied; enabled/disabled transaction semantics deterministic; no historical backfill on enable.
7. Post-commit failure isolation: enqueue commits, then force render/mock adapter/worker failure; order/status remain committed unchanged; notification status/attempts/dead-letter visible; no rollback of order.

**C. State machine, worker concurrency, crash/lease recovery**
1. Claim due only eligible `queued`/`retry_scheduled` due rows, excludes suppressed/dead_letter/cancelled/`sent`/active-lease rows; returns only id/lease/attempt (no PII/tenant).
2. Two concurrent worker sessions call claim with `FOR UPDATE SKIP LOCKED`: disjoint rows, no duplicate active lease; row lock wait/skip behavior proven; attempt_count increments on every claim including recovered.
3. Lease token validation: wrong token, missing token, expired lease, notification not processing, another notification's token → `get_context`/`register_opt_out_token`/`authorize_send`/`record_result` denied without data/state leak.
4. Crash simulation: claim row, terminate/disconnect worker transaction/session before result; lease expires; reaper returns it to `retry_scheduled` (attempt remains counted) or dead-letters when attempts exhausted; a late `record_result` using old lease token is rejected; no state overwrite.
5. Concurrent reaper vs record_result race: synchronize row lock so one wins; either result commits then reaper skips, or reap commits then result rejected; never both state transitions; audit/attempt consistent.
6. Concurrent slow worker vs lease expiry/reclaim: demonstrate documented duplicate-risk path (old worker provider call after reclaim) in mock simulation; verify stale result rejected and provider idempotency key same for notification; record expected duplicate risk (not hidden).
7. Outcome matrix: accepted → `sent` with mock label; transient/outcome_unknown → `retry_scheduled` with bounded backoff values and next_attempt_at; permanent → `failed` no auto retry; max attempts → `dead_letter`; suppressed → terminal no retry. Backoff/retry_after caps/values asserted exactly for proposal policy.
8. Operator requeue/cancel: only permitted states/outcomes and permission; requeue cap enforced; suppressed/opt-out/provider-suppressed never requeued/bypassed; cancel only queued/retry; sent/terminal cancel conflict; all audited; unauthenticated/no-permission/cross-tenant denied.
9. Worker functions cannot call enqueue/operator functions; app cannot call reaper/claim; no hidden pgmq/generic table dependency activated.

**D. Preferences, legal opt-out, provider suppression, marketing consent, opt-out tokens**
1. Transactional preference opted_out blocks send at prepare/authorize (`suppressed preference_opt_out`), even if queued earlier; toggling back per policy permits future notifications only; audit recorded; no marketing consent rows changed.
2. Marketing consent granted does **not** authorise/bypass SC-NOT checks; marketing consent absent/withdrawn does not block transactional sends; SC-NOT never inserts/updates marketing consent.
3. Legal opt-out/consent withdrawal recorded in existing `commerce_consents` per policy version/time/evidence: append/withdrawal semantics preserve history; per approved legal policy blocks affected notifications (or if policy distinguishes required service notices, tests match approved policy); never writes marketing consent; owner-approved policy rule tests.
4. Provider/manual suppression by keyed HMAC hash blocks matching recipient across orders/channels per policy; recipient with different hash not blocked; hard bounce/complaint suppression cannot be cleared by preference/opt-out/prepare/requeue; manual suppression add/revoke requires permission/audit; raw recipient not stored in suppression rows.
5. No-recipient/blocked/anonymised/disabled customer suppressed with safe reason code, no retry; raw contact not logged/stored.
6. Opt-out token: valid token creates/updates transactional preference (and legal opt-out per approved action) once; second use/expired/revoked/wrong-purpose/wrong-storefront/wrong-tenant/unknown token all rejected safely; rate limit triggers; token hash only in DB/audit; raw token not in logs/audit/API response except request itself; no order/customer data returned.
7. Marketing consent table untouched by opt-out token flow; preference vs legal opt-out rows/audit distinguishable.

**E. Customer-safe projection, templates and redaction proof**
1. Seed synthetic tenant/storefront/orders across every allowed event/status with distinctive marker strings placed in excluded sources: order event payload `reason`/from/to/internal notes, operator/assignee names/user IDs/emails, guest access token/hash/expiry, request fingerprint, idempotency key, internal order/quote/customer UUIDs, customer full name/email (non-recipient), delivery address, audit payload. Run mock email and mock SMS capture; assert no marker/hash/raw recipient/token appears in rendered subject/body/text, notification/attempt rows, audit payloads, structured logs or admin API responses.
2. Template compile tests: unknown placeholders, HTML/script injection, CRLF/header injection, invalid URL/slug/reference inputs rejected/escaped; only built-in fixed template versions render; no tenant template table/endpoints/functions exist in initial migration.
3. `notification_get_context` result keys/values audited against exact allowlist; sending to notification not leased/expired rejected; owner function cannot select/return excluded columns (column grants test); masking format verified.
4. Read-only template preview uses static synthetic sample and performs zero adapter calls; no raw recipient accepted; no test-send route/function exists in initial scope.
5. Tracking link: built-in rendered link contains only `/store/<slug>?view=tracking&reference=ORD-…` reference; no guest token/hash/customer id; existing guest tracking/SC-ORD code untouched (diff/test proof); Option B absent.

**F. Migration/regression/evidence**
1. Migration applies cleanly fresh+upgrade, rerun/ACL reconciliation passes, no DELETE grants; verify all expected policies/RLS/FORCE and function ACL matrix matches §5; assert rejected unexpected grants.
2. Full existing storefront order tests (SC-ORD) and SC-INT-PRE-01 suites still pass; no order lifecycle/pricing/idempotency/guest-tracking behavior change when notifications disabled/enabled (except intended transactional intent write/rollback).
3. Worker safe skip when `DATABASE_URL_NOTIFICATION_WORKER` is absent (no connection fallback, log safe, no claims/sends); app startup health unaffected; default settings disabled.
4. Evidence recorded (counts/results/limitations) in a future implementation report; no hosted apply/credential/provider/hosted data mutation in local/disposable tests.

---

## 12. External provider dependencies, secrets and costs (initial vs deferred)

- **Initial scope:** no real provider integration/activation, account, domain, API key, webhook, real email/SMS or external cost. Mock email adapter and mock SMS interface only; mock captures in memory for tests/controlled local UI; never network-sends.
- **Initial server secrets/config needed (names proposed only; none created/set):** `DATABASE_URL_NOTIFICATION_WORKER` (dedicated worker login, server-only; missing → safe skip, no app/DATABASE_URL fallback), `NOTIFICATION_RECIPIENT_HASH_SECRET` (keyed HMAC for suppression matching; required for suppression features; fail-safe if missing), optional `NOTIFICATION_WORKER_POLL_MS`/attempt/lease config values (non-secret); no `RESEND_API_KEY`/SMS keys/provider webhook secrets in initial scope. Worker login creation/owner custody/DB pooler compatibility remain owner-controlled (like maintenance role lessons; document prerequisites).
- **Deferred provider phase (H6a/H6f):** real email provider (ADR-009 recommends Resend pending approval; pricing recheck required: free 3,000/month 100/day, Pro ~$20/mo 50,000 per ADR-009 checked 29 Nov 2026; Postmark entry ~$15/10,000; not approved), real SMS provider (not selected/costed), domain authentication/sender IDs, provider webhooks/secrets, provider terms/DPA/data retention, cost caps/quotas, real test-send recipients, production customer messaging. Provider activation decision/costs/secrets are explicitly deferred and separate; no provider account or secret is created/assumed.

---

## 13. Remaining security, privacy and operational risks

- Fail-closed order/status coupling means a notification schema/DB failure can block order creation/status updates while notifications are enabled; this is the chosen transactional trade-off, must be monitored/alerted, and can be mitigated operationally by disabling notifications (audited) if platform incident policy requires; no silent skip.
- Duplicate external delivery is possible despite controls (§3); must be disclosed to operator/owner; provider idempotency depends on provider capability (deferred provider review).
- Worker credential compromise limits data to claimed customer-safe projection (recipient/order reference/storefront branding) but can send to claimed recipients through configured adapter; provider activation/secret controls, rotation, monitoring required; initial mock scope no network provider.
- PII/contact exposure via provider later requires legal/data-processing/retention approval; initial minimisation avoids storing raw recipient/body in notification tables/logs but existing order/customer contact remains governed by existing privacy policy (OD-17).
- Opt-out token could leak via email client/URL history/Referer; mitigations (hash, expiry, single-use, no-referrer, no external assets, POST confirmation, rate limit) reduce but do not eliminate browser/email-client link exposure; no token in logs/audit.
- Legal basis/consent policy ambiguity could cause over/under-notification; owner/legal decision required before implementation/activation; marketing consent separation enforced.
- Worker outage/crash/backlog/dead-letter and DB pooler custom login role compatibility need monitoring/owner verification like 0035; safe-skip if env missing means intents remain queued and visible, not silently dropped.
- Template content/translation/accessibility/branding/legal footer risks; built-in copy approval and review required; no tenant editing initially reduces injection surface.
- Migration role complexity/hosted Supabase pooler/custom roles and admin prerequisites; disposable non-superuser verification + owner-controlled backup/apply/postflight required; do not reapply 0035.
- Scope creep into marketing/WhatsApp/dispatch/payments/tracking Option B/template editing/real sending remains controlled by explicit exclusions/deferred gates; no accepted SC-ORD/SC-INT changes.

---

## 14. Remaining owner decisions before implementation (updated)

1. **Implementation authorisation:** approve this revised initial scope (H1–H4 local implementation only; no hosted migration/deploy/provider activation) and confirm H5 hosted staging requires separate later authorisation.
2. **Initial permission codes/mapping:** approve `commerce.notification.read` and `commerce.notification.operate` (and their tenant/business scope semantics), and decide which operators/role templates receive them; confirm no template-write code/seed in initial scope.
3. **Built-in template copy/legal footer/support/branding:** approve built-in email/mock-SMS template set, wording for each order status (including cancelled/rejected customer-safe wording), storefront branding/support contact source, legal footer/sender identification, and built-in version policy.
4. **Consent/legal policy (OD-17):** approve legal basis/notice/consent handling for transactional order-status notifications, what legal opt-out means for these messages, how legal opt-out is recorded in existing consent/policy model, and privacy notice/retention periods for notification records/attempts/opt-out tokens/suppressions/audit.
5. **Preference semantics:** decide which channels/categories customers can opt out of, whether opt-out of order-status stops all channels or per channel, and how operator/or customer changes are reflected; confirm marketing consent is never read/used/modified by SC-NOT.
6. **Initial channel/event/settings defaults:** confirm default disabled, initial email-enabled/mock-SMS-disabled (or SMS interface enabled for mock tests), which order events are enabled when a storefront opts in, and whether SMS mock interface is included in initial UI/settings or test-only.
7. **Worker runtime/deployment/credential:** approve worker execution mode (same API service with explicit flag vs separate process), `DATABASE_URL_NOTIFICATION_WORKER` dedicated login creation/custody, pooler/connection compatibility verification, poll/lease/attempt/requeue defaults, and owner-created worker role setup (no app fallback).
8. **Secrets/recipient hashing:** approve `NOTIFICATION_RECIPIENT_HASH_SECRET` generation/custody/rotation for keyed HMAC suppressions and masked display; confirm no provider API keys/webhook secrets in initial scope.
9. **Suppression/requeue policy:** approve max attempts (proposal 5), backoff schedule/lease timeout bounds, requeue cap (proposal 3) and eligible statuses, cancellation eligibility, hard-bounce/complaint revocation policy, and manual suppression authority.
10. **Retention/cleanup:** approve initial retention requirements (no auto-delete in initial scope; retention/cleanup automation deferred decision) and customer anonymisation/block suppression behavior.
11. **Migration/seed authorisation:** approve proposed migration numbering (`0036`, functions `006`, policy `031` — confirm head at implementation) and permission seed migration only when implementation is authorised; confirm no hosted apply under initial local authorisation.
12. **Deferred gates acknowledgement:** confirm real provider activation/real email/SMS/test sends, tenant template editing, tracking-link Option B (separate SC-ORD review), payment notifications (SC-PAY), and retention cleanup automation are all deferred and not required for initial SC-NOT local acceptance; confirm SMS provider/cost remains undecided.
13. **H5 staging verification scope:** if/when separately authorised, confirm mock-only synthetic staging verification is sufficient for initial SC-NOT staging evidence (provider delivery remains explicitly unverified/deferred) or state additional controlled requirements.
14. **Governance/register note:** confirm no new IMPL/STEP/P22 identifier is created and SC-NOT remains planning label H until acceptance.

---

## 15. Approval boundary and confirmation

- This is a **design revision only**. No application code, SQL migration/function/policy, permission seed, database role/function/ACL, environment variable, provider account, credential, real message, hosted change, commit, push or deploy has been created or performed.
- Revision 001 remains preserved as historical proposal. Revision 002 narrows initial scope (built-in templates only; mock email + mock SMS interface; no real sends/provider/webhooks/template editing/test-send/permission template write; tracking Option A only; payment events deferred; provider activation separate) and addresses all ten owner refinements.
- Accepted SC-ORD and SC-INT-PRE-01 implementation, hosted staging evidence, migration 0035, synthetic staging records, D Sams (`DSams Oven & Table/`) and `zList` remain untouched.
- Implementation may proceed only after the owner records decisions in §14 and separately authorises implementation; no hosted apply/deploy/provider action is authorised by this proposal or by local implementation approval.

---

## 16. Final engineering conclusion (16 December 2026)

**Verdict: IMPLEMENTATION-READY for the initial mock-only local scope**, subject only to owner implementation authorisation (including the run/deploy buy-in gate in §3 of the follow-up decision report). Revision 002 is technically sufficient; no further proposal review, architecture rewrite or documentation refinement cycle is required.

**Genuine blocker:** owner authorization to begin local implementation and disposable database verification. Nothing else in revision 002 is a technical blocker. Hosted migration/deployment, hosted role/credential provisioning, provider activation, provider credentials, real customer messages and legal approval for real messaging are separate future authorization gates, not blockers to local mock-only implementation.

**Engineering decisions resolved using existing BOMI conventions (not returned to owner):**
- Initial permission codes: `commerce.notification.read` and `commerce.notification.operate`, using existing `commerce_permission_grants`/`requireCommercePermission` tenant/business scope model; seeded idempotently in the additive migration only when implementation is authorised; no automatic role grants/templates and no `commerce.notification.template.write` in initial scope.
- Retry/lease defaults: max attempts 5; backoff after attempts 1–4 = 60s, 300s, 900s, 3600s with ±20% jitter; provider `Retry-After` capped at 3600s; lease default 120s (bounds 60–900s); claim batch default 20 (bounds 1–100); poll interval 5000ms; requeue cap 3 (only eligible `failed`/`dead_letter`; never suppressed/opt-out); cancel only `queued`/`retry_scheduled`.
- Queue/worker mechanics: dedicated notification tables and SQL functions from §5; no generic `bomi_job_outbox` or pgmq activation; worker module/CLI plus optional in-process runner disabled by default, requiring `DATABASE_URL_NOTIFICATION_WORKER`; safe skip when unset; no app/`DATABASE_URL` fallback.
- Migration sequencing: additive `0036_storefront_notifications.sql`, `database/functions/006_storefront_notifications.sql`, `database/policies/031_storefront_notifications_rls.sql`; confirm head at implementation start; disposable fresh + upgrade-from-0035 only; hosted apply later separate gate; no changes to 0030–0035 or accepted objects (except approved permission seed).
- Settings/defaults: storefront notifications disabled by default; when enabled, email mock enabled and SMS mock channel toggle available but disabled by default; all allowlisted customer-safe order-status events (§8.1) enabled for selected channel when notifications enabled; no real SMS/email provider.
- Templates: built-in code-versioned `order_status_email_v1` / mock-SMS copy; neutral safe wording with no internal notes; read-only preview; no template table/editor/test-send endpoint/UI; legal copy approval remains a separate gate before real customer messages/provider activation.
- Consent/preference/suppression defaults: separate models per §7; transactional preference opt-out suppresses channel/category; provider/manual suppression blocks matching keyed-HMAC recipient; marketing consent ignored for transactional sends and never modified; legal opt-out recorded in existing `commerce_consents` and conservatively suppresses affected order-status sends in local/mock implementation pending separate legal-policy approval before real messaging.
- Opt-out token: 256-bit random opaque token; only SHA-256 token hash stored; default expiry 30 days (bounded 1–90 days); single-use; storefront-bound; GET confirmation page + POST state change; `Referrer-Policy: no-referrer`; existing storefront rate limiter.
- Recipient/suppression hash: keyed HMAC-SHA256 with server-only `NOTIFICATION_RECIPIENT_HASH_SECRET` (local/disposable tests use ephemeral generated key; hosted credential/custody later separate gate); no raw recipient in notification/attempt/suppression/audit/log records.
- Tracking: Option A reference-only `/store/<slug>?view=tracking&reference=ORD-…` link only; Option B deferred to separately reviewed SC-ORD change; no SC-ORD/guest-tracking edits.
- Initial API/UI scope exact per §9: read redacted list/detail, retry/cancel, settings, preferences/suppressions, read-only built-in template catalogue/preview, signed opt-out page; no template write/test-send/webhook endpoints.

**Initial scope and gates:** H1 data/security foundation, H2 capture/templates/lifecycle/preferences/mock adapters/audit, H3 worker/API/UI/opt-out, H4 local regression + disposable adversarial verification + owner local acceptance. Only H1–H4 are in initial implementation scope; hosted staging (H5) and provider/real-message/legal/template-editing/tracking Option B/payment gates (H6) remain separate.

**Required owner authorization:** explicit authorization to implement the initial mock-only local SC-NOT scope (H1–H4, including creating/testing additive `0036`/`006`/`031` locally and disposable PostgreSQL only), with no hosted migration/deploy, no hosted credentials/roles, no provider activation/credentials, no real messages, no commit/push/deploy, and no modification of accepted SC-ORD/SC-INT-PRE-01, migration 0035, staging data, D Sams or `zList` without separate authorization.

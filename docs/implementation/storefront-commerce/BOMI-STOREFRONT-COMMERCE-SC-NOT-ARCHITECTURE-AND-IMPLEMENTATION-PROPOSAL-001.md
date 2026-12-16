# BOMI Storefront Commerce — SC-NOT notifications architecture and implementation proposal 001

**Date:** 16 December 2026
**Package:** SC-NOT — Notifications (planning label **H**, per `BOMI-STOREFRONT-COMMERCE-PACKAGE-BREAKDOWN-001.md` §9)
**Status:** **HISTORICAL PROPOSAL (REVISION 001) — SUPERSEDED FOR CURRENT OWNER REVIEW BY `BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md`; NO SC-NOT IMPLEMENTATION AUTHORISED.** Owner review approved the architecture in principle subject to design refinements; revision 002 records those refinements and the narrowed initial scope. Historical revision 001 text is preserved unchanged below for audit.
**Authority:** Prepared following owner direction to submit the SC-NOT architecture and implementation plan for review before any SC-NOT implementation. This document authorises nothing: no code, no migration, no permission seed, no provider account, no provider secret, no real message, no scheduled job, no hosted change and no provider cost.
**Baseline:** SC-FND/SC-REG/SC-CAT/SC-DEL/SC-ORD are owner-accepted local implementations; SC-INT-PRE-01 is owner-accepted for its implemented and verified hosted staging scope at final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06`; SC-PAY is not implemented; migration head is `0035` (applied/verified hosted staging — do not reapply). Existing `bomi_job_outbox`/`PostgresOutboxJobQueue`/`OutboxJobWorker` are a proposed/local primitive only (`scripts/database/proposed/0015_bomi_job_outbox.sql`; not applied); ADR-008 pgmq is not activated; ADR-009 Resend is recommended but **pending owner approval**; ADR-014 provider abstraction and ADR-005 RLS/FORCE apply; OD-27 (notification provider/templates) remains open.

---

## 1. Scope, objective, exclusions and dependencies

### 1.1 Objective

Notify storefront customers about approved order/payment/fulfilment events through owner-approved channels (email and/or SMS), using safe customer-facing information only, without exposing internal notes, operator-only data or sensitive customer data. Notifications must be durable, tenant-isolated, consent/opt-out aware, auditable, retryable and visible to authorised operators.

### 1.2 In scope (proposed SC-NOT scope — implementation only after owner approval)

- Transactional customer notifications for existing storefront order lifecycle events (order received, accepted/confirmed, preparing, ready, dispatched/out-for-delivery, completed, cancelled/rejected as customer-safe states) and, conditionally later, SC-PAY payment events only when provider-verified payment events exist.
- Email and SMS channels behind one provider/channel abstraction; **mock/controlled adapters first**; no real provider activation or secrets in this proposal.
- Versioned templates with allowlisted variables, safe escaping and customer-safe copy; no internal notes.
- Transactional outbox/delivery model with retries, exponential backoff, terminal failure/dead-letter and operator requeue.
- Consent/opt-out/notification preferences and suppression handling (including bounces/complaints once a provider exists), without using marketing consent as a basis for marketing messages (marketing is excluded).
- Safe tracking-link generation/reference rules; no long-lived guest token or operator secret in message/log/audit.
- Auditability and redacted observability for enqueue, send attempts, provider callbacks, retries, dead-letter, requeue, opt-out, template changes and test sends.
- Operator API and responsive workspace administration (delivery log/detail, templates, preferences/suppressions, retry/requeue, controlled test send gated by configuration).
- Local/disposable/controlled-staging verification (L2/L3 evidence subject to provider decision), documentation and register reconciliation.
- Proposed additive database/RLS/roles/functions noted in §11 for future owner approval.

### 1.3 Explicit exclusions

The following are **explicitly excluded** from SC-NOT (mirroring package breakdown §9 and owner scope):

- **Marketing campaigns**, promotional broadcasts, newsletters, abandoned-cart marketing, segmentation/re-engagement and any bulk marketing tools.
- **WhatsApp/chat integration**, chat widgets, Messenger/Instagram/social messaging and conversational bots.
- **Third-party dispatch messaging** (courier/rider dispatch provider messaging, delivery-network integrations).
- Payment processing/provider implementation (SC-PAY), payment reconciliation, refunds, receipts/tax invoices and card data.
- Customer accounts/registration/history (SC-CUS), storefront template/custom frontend integration (SC-INT), D Sams changes, F&B/kitchen/operations messaging, internal staff chat/push/email broadcasts.
- Provider account creation, provider spend/contracts, provider API keys/secrets, real emails/SMS, domain purchase/authentication and production activation in this proposal.
- Rewriting accepted SC-ORD/SC-INT-PRE-01/SC-FND scope or generic queue infrastructure; no edit of applied migration files; no new IMPL/STEP/P22 identifier.

### 1.4 Dependencies and constraints

- **SC-ORD:** order/status lifecycle and existing `commerce_order_events` (`order_placed`, `status_*`) and order contact data (`contact_email`, `contact_phone`) plus guest tracking token/cookie design. SC-NOT adds notification enqueue hooks orthogonally; it does not change order state transitions/pricing/idempotency semantics.
- **SC-PAY:** payment events are an optional later input, not a prerequisite for order-status notifications; do not invent payment status events before SC-PAY exists.
- **Consent/policy:** existing `commerce_policy_versions` and `commerce_consents` (privacy/terms/marketing/cookies) plus owner/legal privacy/consent decision OD-17; notification preferences/opt-out require approval.
- **Queue/outbox:** reuse existing queue port/worker patterns and governed ADR-008 direction; do not silently activate pgmq or rewrite Workstream B infrastructure.
- **Provider:** owner-approved email/SMS provider, sender identity/domain, templates/privacy approval (OD-27 and §17); where unset/unapproved the system must fail closed with mock/disabled mode and send nothing.
- **Security baseline:** tenant-owned tables require RLS + FORCE, least-privilege grants, no PUBLIC access, no service-role in browser, no secrets in browser/logs; existing migration/acceptance discipline (disposable tests before hosted apply, backup/preflight/postflight for any hosted migration).
- **Branding/copy:** storefront branding/support contact comes from existing storefront configuration; no D Sams changes.

---

## 2. Proposed architecture

### 2.1 Module placement and components

Follow the existing NestJS modular monolith + application-layer modules and `apps/server/src/api/*.controller.ts` + `apps/web` server-rendered workspace patterns:

- **Domain/application module:** `apps/server/src/modules/notifications/application/` (new module aligned with `modules/commerce/application` patterns) owning event-intake, template resolution/rendering, preference/opt-out checks, delivery lifecycle, retry classification and audit calls. Business rules remain in application code/SQL functions, not provider SDKs.
- **Infrastructure adapters:** `apps/server/src/infrastructure/notifications/` containing `NotificationChannelAdapter`/provider adapters (mock/in-memory/file-capture adapters first; provider adapter later only after approval), webhook verification helpers, and queue/worker adapter bound to `JobQueuePort`-style semantics. Provider SDK/API calls stay inside adapters; no caller supplies tenant authority.
- **Order integration hooks:** narrow application calls inside the existing `createOrder` and `updateOrderStatus` transactions (after order/event writes succeed) that record notification intents for mapped events **in the same database transaction**. No provider network call occurs in request transactions. Order creation/status behaviour remains authoritative; notification enqueue is additive and disabled by default per storefront/config.
- **Worker:** server-side polling worker (separate process or same service with explicit `BOMI_WORKER_MODE`-style configuration, owner decision) that claims due deliveries with lease/lock, restores tenant scoping, renders from approved templates, sends through the configured adapter and records attempts. Existing `OutboxJobWorker`/`PostgresOutboxJobQueue` are references for claim/retry/backoff/dead-letter shape, not a ready notification system: `bomi_job_outbox` is proposed/local, its worker acknowledges by deleting rows, has no notification RLS/policy, idempotency, attempt history or lease recovery; SC-NOT therefore adds dedicated notification tables and worker logic while reusing the proven pattern and `JobQueuePort` boundary. pgmq (ADR-008) may later back the queue adapter; no pgmq activation is part of this proposal.
- **Providers:** one `NotificationProviderPort` per channel family (`send`, optional `verifyWebhook`, status/error normalisation). The adapter receives only an already-authorised, already-rendered customer-safe message payload and never widens tenant scope or reads arbitrary tenant data.
- **API controllers:** authenticated operator controller (existing `AuthGuard` + `AuthorisedRequestRunner` + `requireCommercePermission` conventions) for notification administration; server-to-server provider webhook controller with signature verification and no operator JWT; storefront opt-out link handled through a signed-token contract/BFF without exposing operator secrets. Proposed routes/contracts are in §10; no code is created by this proposal.
- **Administration UI:** storefront workspace tab/page under existing `/storefront/[id]` shell (`StorefrontSubNav`) for delivery log/detail, templates and preferences/suppressions plus controlled test send; responsive and permission-aware consistent with existing workspace patterns. Requirements in §12.
- **Feature flags and fail-closed defaults:** `NOTIFICATIONS_ENABLED=false` by default; no storefront notification capability enabled by default; provider mode defaults to `mock`/disabled; provider secrets absent means controlled/mock adapter or explicit disabled state, never accidental real sends.

### 2.2 Data flow

1. Order is placed or an operator changes status via existing SC-ORD transaction.
2. Within that transaction, the existing order/event/audit operations complete and SC-NOT records a notification intent/delivery row for each mapped event/channel when notifications are enabled for the storefront (dedupe key prevents duplicates). If disabled for the storefront, no intent is created (no side effects). Transaction commits atomically with the order status/event; provider is never called in-request.
3. Worker polls due rows using SKIP LOCKED/lease semantics, restores tenant-scoped context, re-checks current opt-out/suppression/preferences and storefront configuration, resolves the active template/version/branding, and renders a redacted customer-safe payload.
4. Worker calls the configured channel adapter (mock or approved provider), with provider idempotency key derived from the notification ID where supported; records attempt start/finish, provider message ID and normalised status, and updates delivery state.
5. Transient failures schedule retry with exponential backoff + jitter; permanent failures/suppression/no-recipient end in failed/suppressed/dead-letter as appropriate. Provider webhooks (when provider approved) update delivered/bounced/complained status idempotently and maintain suppressions.
6. Operator UI/API reads redacted notification records/attempts and can requeue eligible dead-lettered/failed rows under permission and audit. Customer opt-out link updates preferences/suppression under signed-token control and audit.

No internal notes, operator-only audit payloads, assignment data, guest token hashes, provider secrets or raw PII are written into notification messages, logs or audit payloads.

---

## 3. Event catalogue

Existing order statuses are `pending`, `confirmed`, `preparing`, `ready`, `out_for_delivery`, `completed`, `cancelled`, `rejected`; existing `commerce_order_events` types are `order_placed`, `status_<status>`, `order_assigned` (and others). SC-NOT maps only customer-safe events; internal/operator events (`order_assigned`, internal reasons/notes) are never notified.

| Proposed event code | Trigger/source (existing SC-ORD unless noted) | Default customer-safe intent | Default channels | Notes / gating |
| --- | --- | --- | --- | --- |
| `order.received` | `commerce_order_events` `order_placed` (`orders.ts` createOrder) | Order received/placed confirmation, public reference, storefront name, safe tracking link, support contact | Email if email supplied; SMS if phone supplied (owner decision per channel) | Recorded in same transaction as order placement; no internal ids/totals unless privacy-approved |
| `order.confirmed` | `status_confirmed` transition (pending→confirmed) | Order accepted/confirmed | Email/SMS | Customer-safe status only |
| `order.preparing` | `status_preparing` transition (confirmed→preparing) | Order is being prepared | Email/SMS | Customer-safe status only |
| `order.ready` | `status_ready` transition (preparing→ready; collection ready/collection instructions if approved) | Order ready (include collection point/instructions only if privacy-approved and configured) | Email/SMS | No internal staff notes |
| `order.dispatched` | `status_out_for_delivery` transition (ready→out_for_delivery, delivery only) | Order out for delivery / dispatched | Email/SMS | Maps existing `out_for_delivery` status; does not rename/alter SC-ORD status |
| `order.completed` | `status_completed` transition (ready collection or out_for_delivery delivery) | Order completed / thank-you | Email/SMS | No review/marketing request in SC-NOT |
| `order.cancelled` | `status_cancelled` transition | Order cancelled (customer-safe wording; no internal reason/operator identity) | Email/SMS | Never include internal cancellation reason/note |
| `order.rejected` | `status_rejected` transition | Order could not be accepted (customer-safe alternative to “rejected” wording as template-approved) | Email/SMS | Never include internal reason/operator identity |
| `payment.verified` | Conditional on SC-PAY emitting provider-verified payment events (not implemented) | Payment confirmed/received | Proposed later only | Excluded until SC-PAY exists and owner approves payment-event scope; not a prerequisite for order-status events |
| `payment.failed` | Conditional on SC-PAY provider-verified failure events | Payment failed/could not be completed (customer-safe next steps) | Proposed later only | Excluded until SC-PAY exists; no card/payment details in message |
| `payment.refunded` | Conditional on SC-PAY provider-confirmed refund events | Refund processed/approved | Proposed later only | Excluded until SC-PAY exists; exact wording/regulatory content owner-approved |
| `order.tracking` | Explicit notification intent using safe tracking link only | Optional tracking access/reminder (not marketing) | Email/SMS | Only if owner enables; safe-link rules in §4.4; no long-lived guest token in URL |

Additional non-customer events (internal system events, not sent to customers): `notification.suppressed`, `notification.retry_scheduled`, `notification.dead_lettered`, `notification.requeued`, `notification.template_changed`, `notification.preference_changed`, `notification.webhook_received`, `notification.test_sent` recorded in attempts/audit as applicable. Event catalogue is versioned in `packages/contracts` at implementation; disabling an event/category is per-storefront configuration.

---

## 4. Notification lifecycle, idempotency, consent/opt-out and tracking links

### 4.1 States

`queued` → `processing` (leased/locked) → `sent`/`accepted_by_provider` → `delivered` (provider callback where available) or `bounced`/`complained`; `processing` failure → `retry_scheduled` → `processing`; terminal outcomes: `failed`, `dead_letter`, `suppressed`, `cancelled`. `delivered`/`bounced`/`complained` are provider-reported outcomes (not claimed as delivered without provider evidence; mock mode uses explicit mock status and must not be presented as real delivery). Retrying/requeue transitions are audited. Attempt history is append-only.

### 4.2 Idempotency, ordering and staleness

- **Event idempotency:** notification intent created with a unique key tied to `(tenant_id, order_id, order_event_id/event_type, channel, template_code)` (plus optional recipient channel address type), so duplicate request/retry/event replay cannot create duplicate sends. Place unique constraint/index in the database; handler also checks provider idempotency key where available. Provider webhooks deduped by `(provider, provider_event_id)` unique key and signature verification.
- **Event sequencing:** events are rendered from the recorded event/time context (not “current status” arbitrarily), preserving what was approved; outbox ordering per order ensures attempt order is deterministic enough for sequential statuses. Staleness policy (owner decision): intermediate status notifications whose order has since advanced or been cancelled may be marked `cancelled`/`suppressed` with reason `superseded` rather than sent late; terminal/cancelled events should not be suppressed as stale. Default proposal: skip stale intermediate notifications older than a configurable age (e.g., 24h) or if order already reached a later terminal state, while always allowing owner override/disable. No retries after suppression.
- **Concurrency:** worker lease uses `FOR UPDATE SKIP LOCKED` and lease expiry; a crashed worker's stale lease is reclaimable; unique attempt/guard prevents duplicate concurrent sends. Order placement/status transaction is never blocked by provider latency.

### 4.3 Consent, preferences and opt-out

- **Transactional order-status notifications** are treated as service/transactional messages tied to the customer's order contact details; this legal basis/consent policy must be explicitly approved by the owner/legal (OD-17, §17). **Marketing consent is separate and never used for SC-NOT** (marketing excluded).
- Add proposed `commerce_notification_preferences` (`tenant_id`, `storefront_id`, `customer_id`, `channel`, `category` e.g. `order_status`, `opted_out`, `source`, `updated_at`, unique per customer/storefront/channel/category) and `commerce_notification_suppressions` (tenant-scoped channel recipient hash + reason `hard_bounce`/`complaint`/`manual`/`opt_out`, status, timestamps). No raw recipient duplication where a keyed hash suffices (decision §17).
- **Opt-out channels:** email links/headers (List-Unsubscribe / one-click where provider supports) and SMS STOP-style keywords handled through provider webhook/suppression; an authenticated-free signed opt-out token (opaque/hashed at rest, single-purpose, expiry/revocation, rate-limited) is used for web opt-out and never contains PII. Opt-out is checked at enqueue and re-checked at send time; opt-out wins over queued retries. Admin/operator can record manual suppression with permission and audit; customer-facing opt-out actions are audited without logging the raw token/recipient.
- **Pre-send recipient check:** missing recipient for channel, disabled storefront notification config, opt-out, active suppression, or template not active → `suppressed` (or not enqueued at enqueue) with reason code only; no retries. No fallback channel unless owner-approved rule (proposal: no automatic cross-channel fallback by default; each channel independent and opt-out respected per channel/category).

### 4.4 Tracking link rules

Existing SC-ORD guest tracking is protected by a high-entropy guest access token (hashed in DB) issued at order placement and set by the BFF as an HttpOnly cookie; the public storefront page `/store/[slug]?view=tracking&reference=ORD-…` fetches tracking using that cookie. Because email/SMS links open in a different browser/mail client, the existing cookie may not be present. Options:

- **Option A (proposed default, no SC-ORD change):** notification includes a customer-safe link `/store/<slug>?view=tracking&reference=<public_reference>` that uses existing secure-cookie tracking; if the recipient opens on another device without the cookie, the tracking page explains where to use the confirmation link/cookie. It never places the guest token in URL/email/logs. Limitation: cross-device tracking may require an additive token exchange.
- **Option B (additive, requires owner approval and SC-ORD contract/migration):** purpose-limited, high-entropy, hashed, expiring tracking-link token exchanged server-side for read-only customer-safe tracking access (no operator authority), with revocation/rotation/rate limits and no token in logs/analytics. This is the preferred better UX if owner accepts the additive SC-ORD change; explicitly out of SC-NOT-only scope until approved.
- **Option C:** link to a tracking page where customer enters reference + token manually (no token in URL).

No option embeds raw `guestAccessToken`/hash, operator tokens, database IDs or customer email/phone in URL/audit/log. Owner decision `OD-SC-NOT-06` selects A vs B/C (§17).

---

## 5. Channels and provider abstraction

### 5.1 Ports and adapters

- `NotificationChannel = "email" | "sms"`.
- `NotificationProviderPort` (or per-channel `EmailProviderPort` / `SmsProviderPort`) with `send(request: RenderedMessage)` and optional `verifyWebhook(request)`; request contains channel, tenant/notification correlation ID (for provider idempotency), sender identity, recipient address (held in memory only), subject/body (email HTML/text) or SMS body, reply-to/opt-out link metadata, and provider callback URL where applicable.
- `send` returns normalised result: `accepted`/`sent` with provider message ID, or normalised error class (`transient` timeouts/network/429/5xx vs `permanent` invalid address/blocked/auth-config/permanent 4xx) and safe error code/message. Adapter never logs recipient/body/tokens/secrets.
- **Mock/controlled adapters first:** `MockEmailAdapter` / `MockSmsAdapter` (in-memory/file-captured for tests and controlled staging demonstrations) deterministically simulate success, transient failure, permanent failure, timeout/outage, rate-limit and provider webhook statuses; no network calls. These are the only adapters used until owner approves a provider and provides secrets separately. No real provider SDK/account/key is added now.
- **Provider adapter candidates:** Email — Resend recommended per ADR-009 (pending owner approval; behind interface; alternatives Postmark; AWS SES excluded per ADR-015). SMS — no provider selected; owner must approve provider, country coverage, sender ID, cost/quota and compliance before any integration. Provider can be replaced without changing order/catalogue/notification contracts (ADR-014).

### 5.2 Webhooks and delivery receipts

For approved providers supporting status callbacks: server-to-server endpoint with signature verification (raw body, timestamp/replay checks), provider-specific secret from server env only, event ID deduplication, mapping provider message ID → tenant notification, status normalisation (`delivered`, `bounced`, `complained`, `failed`), suppression update for hard bounce/complaint where policy approved, rate limiting and safe error responses. Inbound payload PII is not logged; storage is minimal/redacted with retention policy (owner decision). Unknown/unverifiable events are rejected/recorded metadata-only. Mock adapter may simulate callbacks for tests; no public webhook verification secret is invented.

### 5.3 Provider outage/failure behaviour

Provider call/payload is decoupled from order transaction; provider outage/timeout leaves notification queued/retry_scheduled/dead_letter with visible attempts and no order corruption. Fail closed: missing provider config/mode `mock` never sends real messages; unexpected provider config logs safe configuration error and routes to dead-letter/suppressed according to owner config, never silently to real provider. Rate limits/quota (owner cost caps) enforced per tenant/channel/global where approved; circuit-breaker/backoff avoids hammering an unavailable provider.

---

## 6. Tenant isolation, least privilege and data minimisation

- Every new tenant-owned table includes `tenant_id NOT NULL`, composite tenant-scoped foreign keys to existing tenant/storefront/order/customer/business tables where applicable, `ENABLE ROW LEVEL SECURITY` **and** `FORCE ROW LEVEL SECURITY`, and `REVOKE ALL ... FROM PUBLIC`. Follow existing `database/policies/027`–`030` patterns: `bomi_app` only needed `SELECT/INSERT/UPDATE` grants (no DELETE); operator policies require active membership, selected tenant and exact `commerce.notification.*` grant with business scope; no storefront-public credential/BFF policy grants direct access to notification records.
- **Worker isolation:** cross-tenant claiming/processing requires a narrow least-privilege worker path following the migration 0035 security pattern: dedicated NOLOGIN function-owner role (restricted table privileges), NOLOGIN caller role with EXECUTE only on claim/complete/audit functions, owner-created worker login role used only via a dedicated server-side worker env connection (proposed `DATABASE_URL_NOTIFICATION_WORKER`, owner decision), `SECURITY DEFINER` functions with fixed `search_path=pg_catalog` and schema-qualified references, explicit ACL reconciliation, no PUBLIC/app grants, no caller-controlled custom GUC authorization. Claim/lease functions return only due notification identifiers and minimal tenant/context references; rendering uses a narrow customer-safe projection function/selected columns (recipient contact from order/customer, storefront branding, public reference, approved template) that excludes internal notes, operator identities, audit payload internals and guest token hashes. Worker cannot use a login role with broad access to other modules. As with 0035, no fallback to `DATABASE_URL_APP`/`DATABASE_URL` for privileged worker operations; if worker env is absent, notifications are not processed and service logs safe skip (owner-facing operational state).
- **No cross-tenant provider ambiguity:** provider callback correlation uses provider message ID mapped to one tenant/notification; no tenant id trusted from callback body. All audit/attempts rows tenant-scoped and RLS-forced. Cross-tenant isolation must be proven in disposable tests (tenant A cannot read/render/send/requeue tenant B; app roles cannot access worker functions; public credential cannot read notification data).
- **PII minimisation:** order/customer contact details remain in existing tables; notification attempts/logs store masked recipient (e.g., `a***@domain`, last few phone digits) or keyed recipient hash, never full message body/raw contact/tokens in logs/audit. Provider receives recipient only in-memory at send time. Audit payload contains IDs, event/template codes, status/reason codes, attempt numbers and timestamps only. No internal notes/internal reason/operator identity in messages. Retention/anonymisation: owner/legal decides retention of notification attempts/audit vs provider records (OD-17); customer anonymisation must suppress future notifications; no raw PII in dead-letter error messages (sanitised/truncated error codes only).
- **No service-role in browser:** provider secrets, DB URLs, token-signing/hash keys and worker env remain server-side on Render/API host only; Vercel/browser receives no secrets.

---

## 7. Templates and content rules

- **Template model:** built-in approved default templates in server code/config (versioned, e.g., `builtin-1`) plus optional tenant/storefront overrides stored as versioned rows (`code`, `channel`, `locale`, `version`, `status` draft/active/retired, subject/body/text, content hash, created/published by/at). Every notification stores/records the template code/version/hash used at send time so audit evidence survives later template changes. Activation requires explicit version publish; one active version per tenant/storefront/code/channel/locale; no destructive overwrite (old versions retained/retired).
- **Template set (proposed initial):** event templates for `order.received`, `order.confirmed`, `order.preparing`, `order.ready`, `order.dispatched`, `order.completed`, `order.cancelled`, `order.rejected`; optional `order.tracking`; payment templates deferred until SC-PAY. Channel variants: email HTML + plain-text fallback + subject; SMS concise plain text. English default; locale extensibility later (owner decision if multi-language needed).
- **Content rules:** messages contain only approved customer-safe information: storefront/business display name, customer salutation (minimised, e.g., first name or generic greeting), public order reference `ORD-…`, customer-safe status wording, approved collection/delivery instructions only if privacy-approved, safe tracking link per §4.4, support contact from approved storefront config, legal footer/sender identification (owner-approved). **Never include:** internal notes/reasons (`reason` from operator status updates), operator/assignee names or ids, audit payloads, internal UUIDs, customer/storefront credential data, guest token/hashes, raw payment details, marketing/unsubscribe-from-marketing copy, arbitrary admin-entered code/HTML/JS.
- **Variable allowlist and escaping:** template engine supports only allowlisted variable tokens with strict escaping for HTML/text/SMS; no arbitrary templates/expressions from DB; admin template editing validates variables and rejects unknown tokens before save/publish; preview renders with sample/synthetic data only; no HTML injection/XSS/header injection (strip/reject CR/LF in subject/headers, validate URLs). Template content hash recorded; approved copy/legal footer requires owner sign-off before activation.
- **Admin preview/test:** preview shows exact rendered subject/body/text and variable values for a synthetic sample with clear "preview — no message sent" banner; controlled test send allowed only when configured/provider mode permits and permission granted, audited, rate-limited, default disabled; preview/demo storefront never sends messages.

---

## 8. Retries, backoff, dead-letter and failure handling

- **Classification:** transient = network timeout/connection error/provider 429/5xx/temporary outage; permanent = invalid recipient/blocked/opt-out/suppressed/template invalid/unauthorised provider config/most 4xx. Permanent failures do not retry; suppressed/opt-out never retry.
- **Policy (proposed defaults, owner decision):** maximum 5 attempts (`NOTIFICATION_MAX_ATTEMPTS=5`, configurable, bounded); backoff exponential with jitter, e.g., attempt 1→~1 minute, 2→~5 min, 3→~15 min, 4→~1 hour, 5→terminal (respect provider `Retry-After` where present, capped); stale intermediate notifications skipped/superseded per §4.2; terminal `dead_letter` retains row and attempt history for operator visibility; no database row deletion on success (unlike current generic `bomi_job_outbox` ack-delete primitive).
- **Leases and crash recovery:** worker claims with visibility/lease timeout; if lease expires without completion, row returns to claimable state with safe attempt accounting (bounded to prevent infinite loops); idempotency/provider idempotency key reduces duplicate sends if crash occurs after send before record. Worker batch/poll intervals configurable; per-provider/per-tenant rate limits and concurrency bounds; provider outage circuit/backoff operational config.
- **Dead-letter operations:** dead-letter/failed rows visible in admin UI/API with redacted reason/attempts; authorised operator (`commerce.notification.operate`) can requeue after fixing cause (e.g., provider outage/config or wrong address updated by customer) with mandatory audit event and reset attempt policy bounded; requeue of permanently invalid/opted-out/suppressed rows must be refused unless policy explicitly allows (opt-out/suppression never bypassed). Manual cancel for queued/retry rows allowed; sent/delivered cannot be unsent. No auto-delete of failure evidence; retention per owner policy.
- **Failure visibility/evidence:** dead-letter counts, retry rates, provider error classes, oldest due/attempt timestamps exposed via admin/API metrics; structured logs contain IDs/event/status/error code only (no PII/body/secrets). Provider outage tests verify orders unaffected and notifications recover/terminate visibly.

---

## 9. Auditability and observability

- **Audit events:** reuse existing `audit_events` append-only conventions (tenant-scoped, `action`, `object_type`, `object_id`, `payload` jsonb). Existing `bomi.record_commerce_audit` requires an operator or storefront actor; SC-NOT adds a restricted `SECURITY DEFINER` notification audit helper (fixed `search_path=pg_catalog`, schema-qualified) for system/worker/provider actions, with explicit ACLs following the 0035 role pattern; no caller-controlled GUC authorization. Proposed audited actions: `commerce.notification_enqueued` (or skipped/suppressed reason), `notification_sent`/`delivery_reported`, `notification_failed`/`retry_scheduled`/`dead_lettered`, `notification_requeued`, `notification_cancelled`, `notification_test_sent`, `notification_template_created`/`updated`/`published`/`retired`, `notification_preference_updated`/`opt_out`, `notification_suppression_updated`, `notification_webhook_received`/`processed`/`rejected`. Audit payloads contain IDs/event/template/channel/status/reason codes/timestamps only — never recipient address/body/internal notes/tokens/secrets.
- **Attempt history:** `commerce_notification_attempts` append-only (no UPDATE/DELETE grants to app; insert via worker/restricted flow) gives provider attempt evidence: attempt number, start/finish, normalised status/error code, provider message ID, retry-after/next attempt, template version/hash; no raw PII/body. Notification detail API composes notification + attempts + audit references (redacted).
- **Observability:** structured logs (`structuredLog`) with notification ID/tenant? (avoid tenant PII; tenant UUID acceptable internal), event code, channel, state transition, error class/duration, no PII/secrets/body; counters/log events for queued/due/retry/dead-letter/provider failures/worker heartbeat; monitoring/alert threshold recommendation for dead-letter backlog and provider outage (destination decision ADR-011 owner); no OpenTelemetry secrets/PII in spans. Admin UI/API shows delivery/attempt visibility; no claim of delivery without provider callback evidence.
- **Immutability:** audit/attempt history append-only per existing no-DELETE pattern; template versions retained; status transitions recorded; operator actions require authenticated actor and permission; provider webhooks record provider event evidence with signature-verified flag and no raw PII retention beyond owner-approved policy.

---

## 10. Permissions and API contracts

### 10.1 Permissions (proposed; owner approval required before seeding)

Reuse existing `permissions` catalogue and `commerce_permission_grants` + exact-node authority model (`requireCommercePermission` pattern; no parallel auth). Existing migration trigger enforces `commerce.%` permission codes; add proposed codes via future migration only (not now):

| Proposed code | Purpose | Proposed scope check |
| --- | --- | --- |
| `commerce.notification.read` | View redacted delivery log/detail, attempts, template versions, preferences/suppressions | Tenant or business scope (`commerce` grant pattern; businessId of storefront) |
| `commerce.notification.template.write` | Create/edit/publish/retire storefront notification templates (draft/preview) | Business scope of storefront |
| `commerce.notification.operate` | Requeue/retry dead-letter/failed notifications, cancel queued, record manual suppression/manual opt-out, controlled test send | Business scope of storefront |

- No permission grants are implied to existing roles; role templates/assignment are owner decision (OD-20/OD-27). Public/storefront credentials have no operator permissions; customer opt-out uses signed token flow not operator permission. Permission denial tests required (L2/L3): no read/manage/operate grant denies; cross-tenant/business denied; read-only cannot operate; self-grant not possible; no service-role bypass.

### 10.2 Proposed API contracts (implementation-time; Zod/OpenAPI/DTO parity)

Authenticated operator routes under existing `/api/v1/commerce` controller family (all require `AuthGuard`, tenant/business scope, permission and RLS):

- `GET /api/v1/commerce/notifications` — filters `storefrontId`, `orderId`/`orderReference`, `eventType`, `channel`, `status`, `from`, `to`, `limit`, `offset`; returns redacted summaries (id, tenant-safe identifiers, order public reference, event/template code, channel, status, attempts count, created/updated, masked recipient, last error code; no raw PII/body/internal notes).
- `GET /api/v1/commerce/notifications/:id` — detail + attempts + template version/hash + audit references + safe metadata; no internal notes/PII/secrets.
- `POST /api/v1/commerce/notifications/:id/retry` — requeue eligible failed/dead-letter; idempotent-safe; conflict `409 notification_not_retryable`; audit; permission operate.
- `POST /api/v1/commerce/notifications/:id/cancel` — cancel queued/retry rows; audit; permission operate.
- `GET /api/v1/commerce/notifications/templates?storefrontId=&channel=&code=` — list versions/status; permission read.
- `POST /api/v1/commerce/notifications/templates` — create draft version (validated allowlisted variables/content; no raw HTML/script); permission template.write.
- `PATCH /api/v1/commerce/notifications/templates/:id` — update draft only; permission template.write.
- `POST /api/v1/commerce/notifications/templates/:id/publish` and `/retire` — publish/retire version (one active per code/channel/locale); permission template.write; audit.
- `GET /api/v1/commerce/notifications/preferences?storefrontId=&customerId=` and `PUT /api/v1/commerce/notifications/preferences` — view/update opt-out preference (manual) with permission operate (or read for view) and audit; suppression list endpoints `GET/POST /api/v1/commerce/notifications/suppressions` similarly.
- `POST /api/v1/commerce/notifications/test` — controlled test send to a synthetic/approved address only when provider/mock config permits; permission operate; rate-limited; audited; default disabled; never sends to real customer addresses without explicit config/owner approval.
- Public/storefront opt-out flow (contract shape to finalize): web storefront route/BFF handles opaque signed token (e.g., `/store/[slug]/notifications/opt-out?token=...`) server-side calling a storefront-credential API route (or dedicated token-validated endpoint) `POST /api/v1/storefront/notifications/opt-out` with token; validates expiry/revocation/purpose, records preference/opt-out, audit, rate-limited, no PII in URL/log beyond opaque token (avoid token leakage via Referer by page headers/no external loads; token hashed at rest). No operator JWT/customer login required for opt-out; token cannot access notification history/orders.
- Provider webhook route (when provider approved): server-to-server `POST /api/v1/notifications/webhooks/:provider` (or provider-specific path), signature verified, raw body handling, idempotent event ID, returns minimal status; no AuthGuard operator JWT, no PUBLIC access to other routes; secrets server-only.

Error codes proposed: `validation_failed` (`400`), `permission_denied` (`403`), `notification_not_found` (`404`), `notification_not_retryable` (`409`), `notification_template_conflict` (`409`), `notification_provider_not_configured` (`503` fail-closed for test send/real provider), plus existing `tenant_not_authorised`. Contracts/types in `packages/contracts`, validation schemas in `packages/validation`, controllers follow existing `AuthorisedRequestRunner`/`StorefrontRequestRunner` and `ZodValidationPipe`; no internal table exposure; OpenAPI parity tests.

---

## 11. Database and migration plan (proposed only — no files created, nothing applied)

**No SC-NOT SQL/migration file is created or applied by this proposal.** At implementation start, confirm current migration head and assign next numbers; with current head `0035` the proposed standard sequence is:

- `database/migrations/0036_storefront_notifications.sql` — additive tables, indexes, constraints, seed of proposed permission codes only if owner approves codes, default/versioned template storage shape (built-in code templates may stay in application config; overrides in DB).
- `database/functions/006_storefront_notifications.sql` — restricted SECURITY DEFINER helpers (claim/release/complete notification, audit helper for system/worker, opt-out token validation/consume, customer-safe render context projection) with `SET search_path=pg_catalog`, schema-qualified objects, explicit revoke/grant ACL reconciliation, dedicated NOLOGIN owner/caller roles following migration 0035 pattern.
- `database/policies/031_storefront_notifications_rls.sql` — REVOKE PUBLIC, minimal `bomi_app` grants (no DELETE), ENABLE + FORCE RLS on all notification tenant tables, operator policies using active membership + selected tenant + exact `commerce.notification.*` grant; worker functions/roles not reachable by app/PUBLIC; storefront public credential has no direct notification table access (only narrow opt-out function if designed); no public table exposure.
- `packages/contracts`/`packages/validation` updates and Prisma schema mirroring if repository convention requires (reviewed SQL remains owner of RLS/roles/grants per ADR-006).

Proposed tables (names indicative; final review at contract lock):

1. `commerce_notification_templates` — id, tenant_id, storefront_id (nullable for tenant/business default if approved), code, channel, locale, version, status (`draft`/`active`/`retired`), subject_template, body_html/body_text/body_sms (as applicable), variables allowlist/metadata, content_hash, created_by/created_at, published_by/published_at; unique active per tenant/storefront/code/channel/locale; FK tenant/storefront/business.
2. `commerce_notifications` — id, tenant_id, storefront_id, business_id, order_id (nullable for future payment events), order_event_id (nullable), customer_id (nullable), event_code, channel, status (`queued`/`processing`/`retry_scheduled`/`sent`/`accepted`/`delivered`/`bounced`/`complained`/`failed`/`dead_letter`/`suppressed`/`cancelled`), idempotency_key unique, template_code/version/content_hash (nullable until render), attempt_count, max_attempts, next_attempt_at, locked_at/locked_by/lease_expires_at, last_error_code, last_error_message_redacted, provider_message_id, provider_status, suppressed_reason, created_at/updated_at/sent_at/delivered_at/dead_lettered_at; check constraints; no DELETE grants.
3. `commerce_notification_attempts` — append-only attempt evidence: id, tenant_id, notification_id, attempt_no, status (`started`/`succeeded`/`failed`/`suppressed`), provider_message_id, error_code, error_message_redacted, retry_after_at, started_at/finished_at; unique `(notification_id, attempt_no)`; no UPDATE/DELETE grants to app.
4. `commerce_notification_preferences` — tenant_id, storefront_id, customer_id, channel, category (`order_status` initially), opted_out boolean, source (`customer_link`/`operator`/`provider_webhook`/`system`), updated_at/updated_by nullable; unique active composite; RLS forced.
5. `commerce_notification_suppressions` — tenant_id (or global flag owner decision; default tenant-scoped), channel, recipient_hash (keyed HMAC/hash per owner decision), reason (`hard_bounce`/`complaint`/`manual`/`opt_out`), status (`active`/`revoked`), created_at/revoked_at, no raw recipient required for matching if keyed hash approved.
6. `commerce_notification_opt_out_tokens` — tenant_id, storefront_id, customer_id nullable, channel/category, token_hash unique, expires_at, used_at, revoked_at, created_at; purpose-scoped/opaque; no raw token stored/logged.
7. `commerce_notification_webhook_events` — provider, provider_event_id unique, tenant_id nullable until mapped, signature_verified, processed_at, status/error_code, received_at, minimal payload digest/metadata only (no full PII payload long-term); optional retention cleanup by owner-approved maintenance.

Indexes: due-claim partial index `(next_attempt_at) WHERE status IN ('queued','retry_scheduled') AND locked_at IS NULL`; tenant/storefront/order/status lookup indexes; unique idempotency/dedupe indexes; FK tenant-scoped matching existing pattern. No destructive changes to existing tables required; order integration only inserts notification rows and existing order tables remain unchanged.

Roles/privileges (following migration 0035 lessons; exact names/approval owner decision): dedicated NOLOGIN restricted owner role (least table privileges) owning SECURITY DEFINER functions; NOLOGIN caller role with EXECUTE only; owner-created login role for worker used only via dedicated `DATABASE_URL_NOTIFICATION_WORKER` (or owner-selected worker hosting path), no app/login membership; explicit ACL reconciliation to remove unexpected grants/PUBLIC; no custom GUC authorization; no fallback to app pool for privileged claims. If owner prefers single-server-worker using app connection with tenant context, alternative must still preserve cross-tenant claim security and least privilege (decision §17).

Migration verification/rollback: dispose PostgreSQL 16 fresh schema and upgrade-from-0035 paths; run RLS/role/ACL adversarial matrix, retention/claim/idempotency tests; no hosted apply without separate owner authorization, backup `.local/backups/...`, preflight/postflight and migration register entry; rollback strategy is additive tables/functions with service flag disabled by default (no destructive down migration; inert schema safe); test downgrade/disable behaviour and record.

---

## 12. Administration and UI requirements

- **Workspace route:** add `Notifications` tab to `StorefrontSubNav` → `/storefront/[id]/notifications` within existing workspace shell (`apps/web/src/app/(app)/storefront/[id]/...`), guarded by authentication and permission-aware server loading (`loadStorefrontWorkspace`/existing permission patterns); no silent firing of provider calls from page render/loading.
- **Delivery log/list:** filters by order reference/order id, event type, channel, status, date range; paginated table/list; status pills/attempt counts; masked recipient; relative/absolute timestamps; empty/loading/error/permission-denied states; no raw PII/internal notes; responsive 390/768/1280 no overflow; accessible keyboard/labels. Detail view shows attempt history (redacted), template code/version/hash, provider message/status (no secrets), safe error code, audit trail references, and actions (retry/requeue for eligible states, cancel queued) with confirmation; permission checks enforced server-side and reflected in UI.
- **Templates:** list by event/channel/version/status; preview rendered subject/body/text with synthetic sample data and "preview only — no message sent"; edit draft subject/body with allowed variables list and validation; publish/retire with explicit confirmation; show built-in default vs tenant/storefront override; no raw HTML/script editing uncontrolled; approval copy/legal footer visible; permission-aware actions.
- **Preferences/suppressions:** view customer/channel/category opt-out preferences (masked identity/search by order/customer reference), record/revoke manual suppression with reason and confirmation; respect no-DELETE semantics (revoke/opt-in status changes audited), no bulk marketing/export tooling.
- **Controlled test sends:** separate section, disabled by default and unavailable under mock/disabled config for real recipients; shows current provider mode (disabled/mock/approved), explicit banner "No real messages are sent" when mock/disabled; permission operate, rate-limited, audit. No test sends from demo preview.
- **Operational status/banner:** displays notifications enabled/disabled per storefront, provider mode (without secrets), last worker heartbeat/error posture where safe; dead-letter/retry counts; warning when background worker not configured (e.g., missing worker env) so operators know messages are queued/not sending. Admin guides updated only when implementation approved/complete; current docs continue to say notifications inactive.
- **Customer-facing opt-out page:** storefront-branded minimal page for signed opt-out token: shows channel/category/storefront and success/expired/used/invalid states; no notification/order data exposure; no token in analytics/Referer/external assets; accessible/responsive; rate-limited; tested. Provider webhook has no UI.

---

## 13. Testing, acceptance gates and verification plan

### 13.1 Local verification (L1/L2)

- **Unit/Jest:** template rendering/escaping/variable allowlist/CRLF/URL validation; event→template mapping; state machine transitions; idempotency/dedupe keys; retry classification/backoff/jitter/stale-supersession; dead-letter/requeue rules; consent/opt-out/suppression precedence; PII/log/audit redaction (assert internal notes/reason/operator names/guest token/customer email-phone absent from rendered messages/logs/audit); tracking-link safety; webhook signature/duplicate/replay/unknown event; provider outage/timeout mock; feature-flag default-off and fail-closed config; permission policy helpers.
- **Disposable PostgreSQL integration:** fresh schema + upgrade from 0035; RLS/FORCE/no DELETE/no PUBLIC grants; operator policies with exact `commerce.notification.*` grants; tenant A cannot read/update/requeue tenant B; public/storefront role cannot read notification tables; dedicated worker role/function ACL/ownership/search_path/adversarial denial (app role cannot invoke claim/complete); claim/lease/SKIP LOCKED concurrent worker no duplicate send; stale lease recovery; idempotency constraint; opt-out token hash/expiry/consumption/rate-limit; audit/attempt append-only; retention/cleanup bounds. Use disposable container only.
- **HTTP/API/contract tests:** OpenAPI/Zod/DTO parity; permission denials (read/template.write/operate separation, no grant, cross-business/tenant); CRUD/list/filter/retry/cancel/template/preferences/test-send (mock); webhook signature/idempotency; error codes; no internal notes/PII/secret exposure; opt-out token flow; auth guard boundaries. Playwright/browser local: admin notifications tab/list/detail/templates/retry/preview responsive at 390/768/1280 with mock API or disposable stateful mock; opt-out page; preview/demo no sends; permission/empty/error/loading states.
- **Regression:** existing Jest/typecheck/build/ESLint/Prettier and storefront suites pass; no change to SC-ORD lifecycle/order quote/idempotency outcomes; no migration edit; no secrets in browser bundle.

### 13.2 Acceptance/gates (aligned to acceptance matrix)

- **G0 — Design/owner decisions approved (L0/L5):** owner approves scope, provider/channel choices, template/privacy/consent, tracking-link option, permissions, worker/hosting/DB role, queue approach, cost caps; explicit implementation authorisation for H0/H1 etc.
- **G1 — Local implementation and regression:** H1–H4 code/tests/docs complete; typecheck/build/lint/Prettier/Jest/Playwright/disposable all pass; no hosted mutation; evidence recorded.
- **G2 — Contract/integration:** disposable PostgreSQL + HTTP contract/isolation/adversarial tests pass; RLS/roles/worker security reviewed; OpenAPI parity.
- **G3 — Staging (synthetic/controlled only):** migration apply and deployment only under separate owner authorization; synthetic tenant/storefront/order only; **mock/controlled adapter verification** (send/fail/retry/dead-letter/requeue/webhook simulation, UI/browser/responsive, isolation/security) can be verified without provider; **provider/template/retry L3 gate** requires owner-approved provider/sandbox or controlled staging adapter per owner decision. If real provider is not approved, record provider delivery as **not hosted-verified** and do not claim SC-NOT full acceptance or production readiness. No real customer messages/PII; no hosted fixture destruction.
- **G4 — Provider activation/production (separate owner gate):** provider contract/account/domain authentication/sender verification/secrets/cost approval/privacy/legal approval/monitoring/retention; controlled owner-approved test recipient smoke only; real customer messaging not enabled until this gate passes. SC-NOT acceptance requires all package-breakdown criteria: customer receives only approved status information, opt-out respected, failed notifications visible/retryable, no sensitive internal data in messages, plus template rendering/retry/terminal failure/no internal notes/consent-opt-out/PII redaction/provider outage tests.
- **Rollback/ops evidence:** feature flag off restores no-send behaviour; failure injection/provider outage leaves orders/status correct and notifications visible; migration rollback/disable plan documented; admin guide/troubleshooting/evidence recorded.

---

## 14. External provider dependencies, costs and secrets

- **Email:** ADR-009 recommends **Resend** over Postmark; AWS SES excluded (ADR-015); **pending owner approval, no account/integration exists**. ADR-009 pricing checked 29 November 2026 (recheck before purchase, taxes extra): Resend free tier `3,000 emails/month` with `100/day` cap (build/demo only, too tight for busy pilot days); Resend Pro `$20/month` for `50,000` messages; Postmark entry paid `$15/month` for `10,000`, free `100/month`. Owner must approve provider/plan/account ownership, domain authentication (SPF/DKIM/DMARC), from/reply-to sender identity, staging vs production domain, bounce/complaint handling and budget cap; no provider account, domain change, key or spend is authorised by this proposal.
- **SMS:** no provider selected; no cost estimate verified; owner must approve whether SMS is in initial scope, provider, Nigeria coverage/sender ID, per-message/pricing/quota, compliance/consent/opt-out (STOP) requirements and budget. Do not activate SMS or collect provider credentials before approval. If SMS deferred, implement email + mock SMS adapter only and mark SMS delivery unverified/out of scope.
- **Provider abstraction:** all provider-specific code lives in adapters; mock adapters used for local/disposable/controlled tests; provider replacement does not change order/notification contracts (ADR-014). Webhook verification requires provider secret (server-only).
- **Secrets/env (proposed names only; none created/set):** `NOTIFICATIONS_ENABLED=false`, `NOTIFICATION_EMAIL_PROVIDER=mock`, `RESEND_API_KEY` (only after approval; server-only), `NOTIFICATION_EMAIL_FROM`, `NOTIFICATION_EMAIL_REPLY_TO`, `NOTIFICATION_SMS_PROVIDER=mock`, `SMS_PROVIDER_API_KEY` (only after approval), `NOTIFICATION_SMS_SENDER_ID`, `NOTIFICATION_WEBHOOK_SECRET` (or provider-specific verification secrets), `NOTIFICATION_LINK_TOKEN_SECRET` / recipient-hash key (for signed opt-out/tracking option B and suppression hashing), optional `DATABASE_URL_NOTIFICATION_WORKER`, operational `NOTIFICATION_MAX_ATTEMPTS`, poll/interval/caps. Secrets belong in server host secret stores (Render/API host) per ADR-010, never Vercel/browser/Git/docs/logs; rotation procedure required; missing secrets fail closed (mock/disabled, no real sends).
- **External dependencies/costs summary:** provider subscription/message costs (email/SMS), domain/DNS (existing or new), staging/prod worker compute if separate (ADR-002 hosting cost unknown/pending), monitoring destination (ADR-011 pending), storage negligible for notification rows; owner must approve budget/caps before provider activation. No cost is incurred by this proposal.

---

## 15. Security, privacy and operational risks

| Risk | Impact | Proposed mitigation |
| --- | --- | --- |
| Internal notes/operator reason/assignment leaked in customer message | High — privacy/trust | Notifications rendered only from allowlisted customer-safe fields/template; explicit tests assert no internal reason/operator names/audit payload; code review/redaction tests |
| PII/customer contact/token/secret in logs, audit, dead-letter errors or provider payload retention | High — privacy/security | Masked recipient/hash; sanitised error codes only; no body/raw contact in logs/audit; secrets server-only; retention/anonymisation owner decision |
| Cross-tenant access/worker over-privilege (claim reads other tenant data) | Critical | RLS+FORCE all tables, least-privilege dedicated worker roles/functions following 0035 pattern, explicit ACLs, no GUC-only auth, narrow customer-safe projection, cross-tenant/adversarial disposable tests, no app fallback |
| Unauthorised operator resends/requeues/template edits/test sends | High | Distinct `commerce.notification.*` permissions, server-side checks + RLS, audit, confirmation UI, controlled test-send disabled by default; no self-grant |
| Spam/duplicate sends from retries/duplicate events/concurrent workers | Medium/High | Unique idempotency/dedupe constraints, leases/SKIP LOCKED, bounded retries, stale suppression, provider idempotency key, rate caps; tests |
| Provider outage/timeout corrupts order flow or hides failures | High | Transactional outbox enqueue only (no provider call in request tx); retries/backoff/dead-letter; admin visibility; provider outage tests; worker heartbeat/alert |
| Provider webhook spoofing/replay/tenant confusion | High | Signature/timestamp verification, unique provider event ID dedupe, message-ID→notification tenant mapping, minimal payload retention, rate limits, no public tenant trust |
| Opt-out token enumeration/replay/leak via Referer/analytics | High | Opaque high-entropy token hashed at rest, expiry/revocation/single-purpose, rate limiting, no external assets/Referer leakage, audit without raw token; tests |
| Tracking link cross-device failure or token exposure | Medium/High | Default safe reference link with existing cookie; owner decision on additive scoped tracking token; never put long-lived guest token in URL/email/log; tests |
| Provider/domain reputation spoofing, bounces, SMS pumping fraud/cost overrun | Medium/High | Approved provider/domain auth, sender verification, per-tenant/global rate/quota caps, suppression on bounce/complaint, owner budget approvals, monitoring |
| Consent/legal/privacy non-compliance (order-status legal basis, retention, erasure, Nigeria/provider data processing) | High | Owner/legal approval (OD-17, §17); explicit preference/suppression model; retention/anonymisation policy; provider DPA/terms review; do not use marketing consent/marketing sends |
| Template injection/XSS/header injection/open redirect | Medium/High | Allowlisted variables + strict escaping/validation, no arbitrary code/expressions, reject CRLF/unsafe URLs, server-side rendering, preview tests |
| Worker not configured/crashed/backlog unnoticed | Medium/High | Explicit disabled/worker-not-configured visibility in admin, heartbeat/metrics/alerts, stale lease recovery, dead-letter visibility; fail-closed no sends if worker env absent |
| Secret leakage via browser bundle/logs/docs/migrations | Critical | Server-only env/ADR-010, no service-role/keys in Vercel/browser, bundle marker scan, redaction tests, no secrets in Git/docs |
| Migration/role complexity on hosted Supabase (pooler/custom roles, admin prerequisites) | Medium/High | Disposable non-superuser/fresh+upgrade/rerun verification like 0035; owner-controlled backup/preflight/postflight; do not apply without separate authorization; documented prerequisites/fallback |
| Scope creep into marketing/WhatsApp/dispatch/SC-PAY or D Sams | Medium | Explicit exclusions; separate owner approval; no changes to accepted packages; proposal/register boundaries enforced |
| Overclaiming mock verification as real provider delivery | Medium | Clear labels; L3 provider gate requires owner-approved provider/sandbox; mock statuses never reported delivered; evidence records limitations |

---

## 16. Implementation package breakdown and sequence (planning sub-steps under SC-NOT / label H; no new IMPL/STEP/P22)

No implementation begins until owner approval in §17 and explicit authorisation. Proposed sequence:

| Step | Name | Proposed scope/deliverables | Depends on | Exit / gate |
| --- | --- | --- | --- | --- |
| **H0** | Owner decisions and contract lock | Record exact decisions §17; approve scope/exclusions, channels/provider mode (mock/email/SMS), template copy/sender/legal footer, consent/opt-out policy, tracking-link option, queue/worker/DB role, permissions, cost caps; no code | Owner review | Recorded owner decision; G0 |
| **H1** | Data/security foundation | Additive migration `0036`, functions `006`, policy `031` (numbers confirmed at start), permissions codes if approved, RLS/roles/ACL/audit helper, opt-out token tables; disposable fresh/upgrade + adversarial tests; no hosted apply | H0 | Local migration/RLS/ACL tests; G2 foundation |
| **H2** | Domain, events, templates, preferences | Notifications application module; transactional order enqueue hooks (default off); event mapping; versioned built-in/custom templates; rendering/escaping; preferences/opt-out/suppression; idempotency/staleness; redaction; unit/integration tests | H1 (can partly contract in parallel after H0) | Local Jest/disposable/contract tests |
| **H3** | Worker, retry/dead-letter, provider abstraction | Queue/worker claim/lease/backoff/dead-letter/requeue; mock adapters; provider port; webhook verification route (mock); outage/timeout/failure injection tests; safe logs/metrics | H1/H2 | Worker/idempotency/outage/disposable tests |
| **H4** | Operator API/UI and opt-out/tracking links | Controllers/DTO/Zod/OpenAPI contracts; permissions enforcement; workspace notifications tab/list/detail/templates/preferences/test-send; signed opt-out page; responsive/browser tests; docs updates | H2/H3 | HTTP/contract/Playwright tests; local regression |
| **H5** | Controlled staging verification and owner acceptance | With separate authorization: hosted migration/deploy, synthetic-only staging with mock/controlled adapter (or owner-approved provider sandbox/real test recipient only if separately authorized), evidence, limitations/register reconciliation | H1–H4 + separate hosted authorization + provider decision | G3 (record provider-gap if unapproved) + L5 owner acceptance scope |
| **H6** | Provider activation (optional, separate gate) | Only after separate owner approval: provider account/domain/secrets, cost cap, sandbox/real delivery smoke to owner-approved recipient, monitoring/retention; not assumed part of initial acceptance | H5 + owner provider/legal/cost decision | G4 production/provider gate |

**Sequencing/dependencies:** H0 is mandatory first. H1 precedes/enables H2/H3; H2 and H3 contract can be developed in parallel after H1 with shared contracts; H4 after H2/H3 API; H5 only after local completion and separate hosted authorisation. SC-NOT is independent of SC-PAY for order-status notifications; payment events (if later included) follow SC-PAY contract and a new decision. No edits to accepted package migrations/behaviour beyond minimal additive order hooks; no D Sams/SC-INT/other workstream edits. Registers/evidence reconciled at each acceptance step; D Sams untouched.

---

## 17. Exact owner decisions required

The following decisions must be explicitly recorded by the owner before corresponding implementation steps (no defaults are treated as approved):

1. **OD-SC-NOT-01 — Scope/implementation authorisation:** approve the SC-NOT architecture/plan and authorise implementation of H0–H4 (and separately H1 migrations) within the stated scope/exclusions; confirm planning label H and no new IMPL/STEP/P22 number; confirm payment events excluded until SC-PAY.
2. **OD-SC-NOT-02 — Email provider/account/budget/domain:** approve Resend (ADR-009) or alternative; account ownership; staging vs production sender domain; from/reply-to; plan/budget (free-tier 100/day cap acknowledged or Pro `$20/mo` approved; rechecked pricing); domain authentication ownership; no account/secret created until approved.
3. **OD-SC-NOT-03 — SMS inclusion/provider:** decide whether SMS is included in initial SC-NOT implementation or deferred; if included approve provider, Nigeria coverage/sender ID, cost/quota/budget cap, compliance/STOP handling; if deferred approve email + mock SMS only and mark SMS unverified.
4. **OD-SC-NOT-04 — Channel activation policy:** confirm notifications disabled by default per storefront; which events/channels enabled when a storefront opts in; who can enable (permission/role); default template copy, sender identity, legal footer/support contact and collection/ready instructions wording approval.
5. **OD-SC-NOT-05 — Consent/legal/privacy policy:** approve legal basis/consent treatment for transactional order-status notifications vs opt-out; privacy notice/retention/erasure/anonymisation periods for notification records/attempts/audit/provider data (OD-17); whether promotional/marketing consent is ever involved (proposal: never; marketing excluded); provider data processing/terms review.
6. **OD-SC-NOT-06 — Tracking link strategy:** choose Option A (existing cookie-based safe reference link, no SC-ORD change; cross-device limitation), Option B (additive SC-ORD scoped tracking-link token exchange with security design/tests — preferred UX if owner accepts contract change), or Option C (manual reference/token entry); confirm no long-lived guest token in message URL/logs.
7. **OD-SC-NOT-07 — Queue/worker architecture and hosting:** confirm dedicated notification outbox/delivery tables + Postgres worker using existing `JobQueuePort`/worker patterns (recommended) vs activating generic `bomi_job_outbox`/pgmq first; confirm worker runs on same API service with `BOMI_WORKER_MODE`-style flag or separate worker process; poll/lease/config values; dedicated worker DB login/`DATABASE_URL_NOTIFICATION_WORKER` vs approved alternative least-privilege design.
8. **OD-SC-NOT-08 — Permissions and role mapping:** approve proposed `commerce.notification.read`, `commerce.notification.template.write`, `commerce.notification.operate` codes/scope model; decide which roles/actors receive them (and confirm owner/role-template mapping decision); confirm add-only seed migration approval separately.
9. **OD-SC-NOT-09 — Template editing model:** decide whether storefront admins can edit/version templates in SC-NOT initial phase or whether initially only owner-approved built-in templates are used (custom editing later); approve allowed variables/content rules and default copy/legal review.
10. **OD-SC-NOT-10 — Retry/dead-letter/requeue policy:** approve default max attempts (proposal 5), backoff/jitter schedule, stale-intermediate supersession (e.g., 24h), requeue authority/limits, provider circuit-breaker/quota caps, cancellation rules and no-delete retention.
11. **OD-SC-NOT-11 — Provider verification/testing and real-message boundary:** confirm local/disposable/controlled staging uses mock/controlled adapter only; decide whether an owner-approved provider sandbox and/or real email/SMS to owner-controlled test recipient(s) is allowed only after provider approval (explicit recipient/caps/no customer data); confirm no real provider activation/secrets/costs without separate authorisation.
12. **OD-SC-NOT-12 — PII/data minimisation, hashing keys and retention:** approve no raw recipient/body in notification/attempt/audit/log records; approve keyed hash approach/secrets for suppression/opt-out (and tracking option B if chosen); approve retention/anonymisation/customer-erasure integration and provider webhook payload minimal retention.
13. **OD-SC-NOT-13 — Admin UI scope:** confirm storefront-scoped Notifications tab/log/detail/templates/preferences/suppressions/test-send vs tenant-wide view; decide whether customer opt-out/manual suppression management is in initial UI; confirm test-send permission/rate limits.
14. **OD-SC-NOT-14 — Staging/L3 and acceptance path:** approve staging verification plan/separate hosted authorisation; decide whether SC-NOT acceptance may be recorded with controlled mock adapter only (with provider-delivery L3 gate explicitly open) or requires owner-approved provider/sandbox delivery before acceptance; approve migration numbering/apply authorisation when ready (proposed `0036`/`006`/`031`, not created).
15. **OD-SC-NOT-15 — SC-PAY payment events and D Sams/custom frontend boundary:** confirm payment event notifications deferred until SC-PAY exists and separately approved; confirm D Sams and SC-INT custom frontends are not modified by SC-NOT and any future deep-link/tracking integration is a separate interface decision.
16. **OD-SC-NOT-16 — Provider/worker secrets custody:** approve exact secret/env names and server-side secret stores (`RESEND_API_KEY`, `SMS_PROVIDER_API_KEY`, webhook/link/hash secrets, `DATABASE_URL_NOTIFICATION_WORKER`) and rotation/custody owner, confirming no secrets on Vercel/browser/Git/docs.

Related existing decisions remain open: OD-17 (privacy/retention/legal), OD-20 (commerce permission codes/role templates), OD-27 (notification provider/templates), OD-28 (staging/production hosting/monitoring). Owner acceptance of this proposal must explicitly record which OD-SC-NOT decisions are approved and which remain open.

---

## 18. Approval boundary and confirmation

- This document is **planning only**. No SC-NOT code, controller, worker, adapter, template file, migration (`0036`/`006`/`031` or any numbered file), permission seed, role/function, env var, provider account, API key, domain/DNS change, hosted SQL/deploy, real message or cost was created, applied or incurred.
- Existing `bomi_job_outbox`/`PostgresOutboxJobQueue`/`OutboxJobWorker` remain proposed/local primitives; ADR-008 pgmq and ADR-009 provider remain inactive/pending; no claim is made that a notification system exists.
- No hosted staging mutations or fixture alterations were performed; synthetic fixture/2 open quotes/12 withdrawn media from SC-INT-PRE-01 remain retained; separate defect `SC-DEF-001` remains open; no production-readiness claim is made.
- Implementation may proceed only after the owner reviews this proposal, records the exact required decisions in §17, and separately authorises the implementation steps/migrations/deployment/provider actions in writing. On approval, the implementation must follow the security/RLS/role/audit/testing/acceptance gates in this document and reconcile implementation, approval and migration registers when evidence exists.

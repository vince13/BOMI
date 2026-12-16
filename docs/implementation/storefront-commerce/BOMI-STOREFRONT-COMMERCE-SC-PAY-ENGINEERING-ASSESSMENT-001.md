# BOMI Storefront Commerce — SC-PAY engineering assessment 001

**Recorded:** 2026-12-16 (UTC)  
**Status:** **IMPLEMENTATION-READY ASSESSMENT** — no implementation authorised by this document  
**Scope:** Payment architecture for Workstream G on existing BOMI staging (Render + Vercel + Supabase), building on owner-accepted **SC-ORD**, **SC-INT-PRE-01**, and **SC-NOT H5b** (mock-only).  
**Explicit exclusions:** No provider accounts, credentials, migrations, hosted SQL, production deploy, real transactions, refunds, or changes to accepted SC-ORD/SC-INT/SC-NOT behaviour.

---

## 1. Current baseline (code and schema)

| Area | State | Evidence |
|------|--------|----------|
| Order `payment_status` | Column on `commerce_orders`: `not_required` (default on create), `pending`, `paid`, `refunded`, `failed` | `database/migrations/0030_storefront_commerce_foundation.sql`; `orders.ts` inserts `not_required` |
| Storefront capability | `online_payment` capability exists; default **disabled** on new storefronts | `storefronts.ts` seed |
| Public order create | No payment step; guest checkout proceeds without provider | `StorefrontPublicController` + `createOrder` |
| Operator UI | Shows `paymentStatus`; copy notes future SC-PAY | `apps/web/src/app/(app)/orders/[reference]/page.tsx` |
| Finance ledger `finance_payments` | IMPL-007 internal finance record; **no** provider ref, webhook idempotency, or commerce order FK | `0007_finance.sql`; risks register **SC-GAP-13** |
| SC-NOT events | Order lifecycle only (`order_placed`, `status_*`); **no** `payment_*` codes | `packages/contracts/src/storefront-commerce.ts` |
| Staging providers | Notifications: `mock` email/SMS (`render.yaml`); **no** Paystack/Flutterwave secrets on Render snapshot | Focused regression 2026-12-16 |
| OpenAPI commerce payments | **None** — only legacy finance listing paths under operational/business-control | `/api/v1/operational/finance/payments` |

**Design principle:** SC-PAY must introduce a **dedicated commerce payment domain** (intents, provider events, reconciliation). Do **not** overload `finance_payments` or post storefront card payments into IMPL-007 without a separate owner decision.

---

## 2. Payment architecture (recommended)

### 2.1 Lifecycle and state machine

**Payment intent** (1:1 with an order checkout attempt while `online_payment` is enabled):

```
created → requires_action → processing → succeeded
                    ↘ abandoned (timeout/customer exit)
                    ↘ failed
succeeded → refund_pending → refunded_partial | refunded_full
```

**Order `payment_status`** (existing column — server authority only):

| Provider / intent outcome | Order `payment_status` | Order `status` note |
|---------------------------|------------------------|---------------------|
| Checkout not required (capability off) | `not_required` | Unchanged (today) |
| Intent created, awaiting customer | `pending` | Typically `pending` |
| Provider confirms success | `paid` | May auto-`confirmed` or stay `pending` until operator policy (owner decision **OD-PAY-01**) |
| Provider failure / abandon | `failed` or revert to `pending` with retry | No fulfilment on unpaid |
| Full refund | `refunded` | Does not auto-cancel fulfilment (operator rules) |

Fulfilment transitions (`confirmed` → …) must **not** rely on client callbacks; gate on `payment_status = paid` when `online_payment` is enabled (configurable fail-closed).

### 2.2 Intent creation and order association

1. Customer completes quote (existing SC-ORD path).
2. **New:** `POST /api/v1/storefront/payments/intents` (signed storefront session) with `quoteId`, optional `returnUrl` (allowlisted same-origin paths only).
3. Server validates quote freshness, amounts (`total_minor`, `currency_code`), storefront capability, and idempotency (`Idempotency-Key` scoped to storefront + quote).
4. Insert `commerce_payment_intents` + link `commerce_orders` (or create order in `pending` + `payment_status=pending` in one transaction — prefer **order first, then intent** to preserve SC-ORD idempotency semantics).
5. Call provider adapter `initializePayment` → return **client-safe** fields only (public key, reference, authorization URL / access code).

Amount rule: **integer minor units** end-to-end (`bigint`/`integer` in DB); convert to provider subunits at adapter boundary with explicit currency table (NGN kobo = 1:1).

### 2.3 Provider adapter abstraction

Mirror **SC-NOT** `notification-adapters.ts`:

```text
PaymentProviderAdapter
  initialize(input) → { providerReference, clientPayload, expiresAt }
  verifyWebhook(headers, rawBody) → ProviderEvent | reject
  parseEvent(raw) → normalized PaymentProviderEvent
  fetchStatus(providerReference) → reconciliation snapshot (optional pull)
  refund(input) → RefundResult (deferred MVP+)
```

Implementations: `MockPaymentAdapter` (local/disposable/staging default), `PaystackAdapter`, `FlutterwaveAdapter` (sandbox first). Selection via `PAYMENT_PROVIDER` env + per-storefront override row.

### 2.4 Tenant-level configuration and activation

- **Platform env:** webhook signing secrets, platform secret keys (Render sync:false), default provider.
- **Per storefront row** `commerce_storefront_payment_settings`:
  - `enabled`, `provider` (`mock` | `paystack` | `flutterwave`)
  - `provider_subaccount_code` (split/settlement target for business)
  - `public_key` (safe to expose to BFF)
  - `secret_ciphertext` / IV / tag (encrypted with `STOREFRONT_CREDENTIAL_KEYS` pattern) **or** reference to env-only secret for MVP single-merchant
  - `webhook_tolerance_seconds`, `auto_confirm_order_on_paid` boolean
- Enable only via operator API with `commerce.payment.configure` + audit (`commerce.payment_settings_changed`).

### 2.5 Reconciliation

- Append-only `commerce_payment_provider_events` (unique on `provider`, `provider_event_id`).
- Worker or synchronous webhook handler updates intent + order + writes `commerce_order_events` (`payment_succeeded` internal-only) in **one transaction** when transitioning to `paid`.
- Scheduled reconciliation job (cron on Render): pull stuck `processing` intents older than N minutes; compare provider API; mark `failed` or `succeeded`; metrics + operator visibility.
- Disagreement queue: `commerce_payment_reconciliation_cases` for manual operator review (read-only list + export).

---

## 3. Security

| Control | Approach |
|---------|----------|
| Webhook signature | Provider-specific HMAC (Paystack SHA512 of raw body + secret); constant-time compare; reject on mismatch **before** JSON parse |
| Replay protection | Store processed event IDs; reject duplicate `provider_event_id`; optional timestamp skew window |
| Idempotency | HTTP `Idempotency-Key` on intent create; DB unique `(storefront_id, idempotency_key)`; webhook idempotency separate from order idempotency |
| Tenant isolation | RLS on all new tables; webhook handler resolves tenant via `provider_reference` → intent → storefront; no cross-tenant updates |
| Authorization | Public: signed storefront only for intent create/status poll (safe fields); Operator: `commerce.payment.read` / `.configure` / `.operate`; Webhook: dedicated unauthenticated route with signature only |
| Secret storage | Render env for platform keys; per-storefront secrets encrypted at rest; never in Vercel client bundle; scan CI as per SC-INT |
| Client manipulation | Order `payment_status` not writable from storefront or operator PATCH; only payment service functions transition status |
| Audit | `record_commerce_audit` for settings changes, manual reconciliation, refund requests |
| PII | Do not store PAN/CVV; provider handles PCI; log provider reference + amount only |

---

## 4. Reliability

| Scenario | Handling |
|----------|----------|
| Duplicate webhook | Unique constraint on provider event id; return 200 after noop |
| Out-of-order events | State machine ignores regressions (e.g. `failed` after `succeeded` → alert, no downgrade without operator) |
| Delayed `charge.success` | Order stays `pending`/`payment_status=pending`; reconciliation job + customer messaging (future SC-NOT `payment_received` — separate approval) |
| Provider timeout on initialize | 502 to client; no intent row or mark `failed` with safe code |
| Abandoned checkout | TTL on intent (`expires_at`); cron marks `abandoned`; slot/stock already held per SC-ORD — document race with owner (**OD-PAY-02**: hold vs release) |
| Partial refund | MVP: **defer**; schema leaves `refunded_amount_minor`; adapter stub |
| Full refund | MVP: **defer** provider call; operator records intent for manual provider refund |
| State disagreement | Reconciliation case + operator UI; never trust client redirect alone |

Retry: webhook handler fast-ack 200; processing errors → retry from provider; internal failures → logged + dead-letter row for replay tool (operator-only).

---

## 5. BOMI integration

### 5.1 SC-ORD

- Reuse quote conversion and idempotency; add payment gate before `confirmed` when online payment enabled.
- Optional: separate `order_placed` notification until paid (**OD-PAY-03**); today SC-NOT fires on order create — enabling payment may require **not** enqueueing customer email until `paid` (SC-NOT template mapping change; owner gate, not silent change).

### 5.2 SC-NOT

- **Do not modify** accepted H5b implementation in MVP slice.
- Future additive event codes: `payment_received`, `payment_failed` (contracts + templates + settings matrix) under **payment notifications** owner gate (matrix §3.13 / H6 sibling).

### 5.3 API endpoints (proposed)

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/api/v1/storefront/payments/intents` | Storefront HMAC | Create intent |
| GET | `/api/v1/storefront/payments/intents/:reference` | Storefront HMAC | Safe status poll |
| POST | `/api/v1/commerce/webhooks/payments/:provider` | Signature | Ingest webhooks |
| GET | `/api/v1/commerce/payments` | Operator JWT | List intents |
| GET | `/api/v1/commerce/payments/:id` | Operator JWT | Detail + events |
| PUT | `/api/v1/commerce/payments/settings` | `commerce.payment.configure` | Storefront payment config |
| POST | `/api/v1/commerce/payments/:id/reconcile` | `commerce.payment.operate` | Force status pull (sandbox) |

### 5.4 Permissions (proposed seed)

- `commerce.payment.read` — list/view intents and reconciliation cases  
- `commerce.payment.configure` — enable provider, subaccount, behaviour flags  
- `commerce.payment.operate` — reconcile, cancel intent, request refund (later)

### 5.5 Database (proposed migration **0037+**)

New objects (indicative):

- `commerce_payment_intents`
- `commerce_payment_provider_events`
- `commerce_storefront_payment_settings`
- `commerce_payment_reconciliation_cases` (optional MVP+)
- SECURITY DEFINER functions: `bomi.commerce_apply_payment_provider_event(...)`, `bomi.commerce_create_payment_intent(...)`
- RLS policy file `032_storefront_payments_rls.sql` (follow 031 pattern)
- Dedicated role `bomi_payment_webhook` (NOLOGIN, function-only) if webhook uses DB login

Indexes: `(tenant_id, storefront_id, created_at)`, unique `(provider, provider_reference)`, unique `(provider, provider_event_id)`.

### 5.6 Operator PWA and business workflows

- **Commerce → Storefront → Payments** (settings tab): enable online payment, pick provider, subaccount code, test mode banner.
- **Commerce → Orders**: payment status badge, link to intent detail, “verify payment” for `operate` grant.
- **Commerce → Payments** (optional list view): filters by status/storefront/date.

### 5.7 Reporting and audit

- Audit actions as above; no card data in exports.
- Settlement reporting remains provider-dashboard + optional CSV export of intents (amount, fee, net) — **deferred** until split/settlement API integrated.

---

## 6. Provider strategy (Nigeria, initial market)

Comparison for **multi-tenant marketplace** (BOMI platform, per-business settlement):

| Criterion | Paystack | Flutterwave |
|-----------|----------|---------------|
| Merchant onboarding | Subaccounts API + dashboard; bank verification | Subaccounts + split; marketplace liability on platform |
| Methods (NG) | Card, bank transfer, USSD, pay-with-bank, etc. | Card, bank, USSD, mobile money (varies) |
| Currency | NGN native; amount in kobo | NGN native; subunit in API |
| Fees / settlement | Published fee schedule; T+1 typical (verify current) | Similar; verify current pricing |
| Webhooks | `charge.success`, signature HMAC-SHA512 | `charge.completed` family; verify signature docs |
| Refunds | API + dashboard | API + dashboard |
| Split / multi-tenant | **Strong:** subaccount per vendor, dynamic split on initialize | Subaccounts + `transaction_split_ratio` |
| Integration complexity | Mature Node SDK, clear initialize + verify | Mature SDK; slightly more payload variance |
| Platform risk | Split settlement reduces platform float | Docs emphasise merchant vetting/disputes on platform |

**Recommendation (superseded 2026-12-16):** Owner policy is **Moniepoint first**, **Paystack second**, N-provider registry — see `BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-STRATEGY-AND-WP1-COMPATIBILITY-001.md`. Paystack remains the documented **online checkout / split** reference; Moniepoint integration path must be validated for web vs POS (**OD-PAY-04** revised).

**MVP merchant model:** Start with **single platform Paystack account + subaccount per business** on staging sandbox; production may require per-business KYC — track as owner/legal gate.

---

## 7. Delivery plan

### 7.1 Minimal viable payment scope (MVP)

1. Mock provider only on local + staging (no live keys).  
2. Enable `online_payment` on smoke storefront in staging **after** owner authorises implementation.  
3. Card/bank redirect via Paystack **sandbox** only.  
4. Webhook → `paid` → optional auto-`confirmed`.  
5. Operator read-only payment detail on order.  
6. **Out of MVP:** refunds automation, split fee reporting, payment-tied SC-NOT, multi-provider choice UI, finance ledger posting.

### 7.2 Work packages and acceptance criteria

| ID | Package | Acceptance (summary) |
|----|---------|----------------------|
| **SC-PAY-WP1** | Schema + RLS + disposable matrix | 100% disposable checks; no PUBLIC; tenant isolation tests |
| **SC-PAY-WP2** | Mock adapter + intent API + storefront BFF | Disposable E2E: quote → intent → mock webhook → `paid`; no secret in web bundle |
| **SC-PAY-WP3** | Paystack sandbox adapter + Render webhook route | Sandbox initialize + signed webhook tests; duplicate webhook idempotent |
| **SC-PAY-WP4** | Operator settings + order UI | Permission gates; audit on enable; read intent from order detail |
| **SC-PAY-WP5** | Hosted staging verification | Scripted probes + one Playwright path; preserve SC-NOT mock-only |
| **SC-PAY-WP6** | Reconciliation cron (light) | Stuck intent detection in sandbox; no production cron without gate |

### 7.3 Local / disposable test strategy

- Extend `storefront-commerce-disposable-test.mjs` with payment intent + webhook simulation.  
- Jest: adapter unit tests (signature verify vectors from provider docs).  
- Playwright: mock provider button on template checkout (feature-flagged).  
- Never use real card numbers in CI; use provider test cards in sandbox job only.

### 7.4 Hosted staging verification strategy

- `pnpm test:hosted-sc-pay-staging` (future): non-destructive — settings read, sandbox intent with test amount, webhook inject via provider test tool, cleanup synthetic intent rows.  
- Re-run `pnpm test:hosted-storefront-focused-regression` after deploy.  
- Do **not** re-run full H5b unless payment routing regresses notifications.

### 7.5 Security and operational gates

- Owner approval to implement SC-PAY (this assessment).  
- Owner approval for **sandbox credentials** on Render (sync:false).  
- Separate gate for **live** keys, subaccount KYC, and production commerce.  
- Webhook URL allowlisting on provider dashboard (staging Render URL).  
- Bundle/secret scan in CI (existing SC-INT checks).

### 7.6 Deferred capabilities and open decisions

| ID | Decision |
|----|----------|
| OD-PAY-01 | Auto-confirm order on `paid` vs stay `pending` for operator review |
| OD-PAY-02 | Stock/slot hold duration while payment pending |
| OD-PAY-03 | SC-NOT: notify on `order_placed` vs only after `paid` when online payment on |
| OD-PAY-04 | Paystack-only vs dual provider at launch |
| OD-PAY-05 | Whether to ever link commerce payments to IMPL-007 `finance_payments` |
| OD-PAY-06 | Customer refund UX and chargeback policy |

---

## 8. Security and operational risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Webhook forgery | Critical | Signature verify + secret rotation runbook |
| Paying without stock | High | Keep SC-ORD locks; payment timeout releases (OD-PAY-02) |
| Platform liability (marketplace) | High | Merchant onboarding policy; Flutterwave/Paystack dispute rules |
| Secret leakage via Vercel | Critical | Keys only on Render; BFF uses server env |
| Double spend (duplicate webhooks) | High | Idempotent event store |
| SC-NOT scope creep | Medium | Payment notifications separate approval |
| Accepted package regression | Medium | Focused regression + disposable matrix on each WP |

---

## 9. References

- `BOMI-STOREFRONT-COMMERCE-SC-ORD-IMPLEMENTATION-001.md`
- `BOMI-STOREFRONT-COMMERCE-SC-NOT-IMPLEMENTATION-001.md`
- `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-MATRIX-001.md` §3.13–3.14
- `apps/server/src/modules/commerce/application/notification-adapters.ts` (adapter pattern)
- `apps/server/src/infrastructure/storefront/storefront-request-runner.ts` (public auth)
- Paystack: [Split payments](https://paystack.com/docs/payments/split-payments/), webhooks  
- Flutterwave: [Split payments](https://developer.flutterwave.com/docs/split-payments)
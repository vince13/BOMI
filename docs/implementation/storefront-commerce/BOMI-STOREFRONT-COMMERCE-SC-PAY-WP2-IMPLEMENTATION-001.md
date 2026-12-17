# BOMI Storefront Commerce — SC-PAY WP2 implementation 001

**Status:** **HOSTED STAGING ACTIVATED** (mock-only; see `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP2-HOSTED-STAGING-ACTIVATION-001.md`)  
**Baseline:** WP2 APIs `5760e06`; hardening commit on `main`  
**Date:** 17 December 2026

## 1. Scope delivered

| Area | Summary |
|------|---------|
| WP2-A | Operator payment configuration, registry read, checkout preview, order-provider discovery |
| WP2-B | Storefront-signed payment intent create/status (server-derived amounts) |
| WP2-C | `mock`, **Moniepoint** (POS/terminal/transfer only), **Paystack** (simulated online init) adapters |
| WP2-D | Webhook route with signature verification → `bomi.commerce_apply_payment_provider_event` |
| WP2-E | Stable `paymentErrorCodes` + HTTP mapping |

**Migrations on staging (`0041`, `0042`):** Applied 17 Dec 2026; see hosted activation doc. Production not in scope.

## 2. HTTP API contracts

### Operator (JWT) — `api/v1/commerce`

| Method | Path | Permission |
|--------|------|------------|
| GET | `/payments/providers/registry` | `commerce.payment.read` (tenant) |
| GET | `/payments/settings?storefrontId=` | `commerce.payment.read` (business via storefront) |
| PUT | `/payments/settings` | `commerce.payment.configure` |
| GET | `/payments/checkout-preview?...` | `commerce.payment.read` |
| GET | `/payments/order-providers?orderId=&checkoutMode=` | `commerce.payment.read` |
| GET | `/payments/intents?storefrontId=` | `commerce.payment.read` |
| GET | `/payments/intents/:id` | `commerce.payment.read` |

### Storefront (HMAC) — `api/v1/storefront`

| Method | Path | Notes |
|--------|------|--------|
| POST | `/payments/intents` | `Idempotency-Key` required; calls `commerce_create_payment_intent` |
| GET | `/payments/intents/:reference` | `provider_reference` poll |

### Webhooks — `api/v1/commerce/webhooks/payments/:provider`

| Method | Path | Auth |
|--------|------|------|
| POST | `/:provider` | Provider HMAC secret, or **`PAYMENT_WEBHOOK_MOCK_MODE=1`** + `x-payment-webhook-mock-signature: test` in tests only |

## 3. Provider capabilities and limitations

| Provider | Confirmed in WP2 | Not offered |
|----------|------------------|-------------|
| **Moniepoint** | `pos_push`, `terminal`, `transfer_notification` client instructions; subscription-secret style webhook verify hook | **No** hosted online redirect/modal (distinct from Monnify; `onlineRedirectCheckout` unconfirmed) |
| **Paystack** | Simulated `authorizationUrl` + `charge.success` webhook normalization; HMAC-SHA512 verify when `PAYSTACK_WEBHOOK_SECRET` set | Outbound REST init disabled unless `PAYMENT_ADAPTERS_OUTBOUND_ENABLED=1` (not used in tests) |
| **mock** | Inline mock authorize path | — |

Secrets: `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `MONIEPOINT_WEBHOOK_SECRET` / `MONIEPOINT_SUBSCRIPTION_SECRET` — server env only, never API responses.

## 4. Security

### 4.1 Webhook fail-closed verification

- Missing `PAYSTACK_WEBHOOK_SECRET` / `MONIEPOINT_WEBHOOK_SECRET` **rejects** webhooks (no implicit mock).
- Mock acceptance requires **`PAYMENT_WEBHOOK_MOCK_MODE=1`** and header **`x-payment-webhook-mock-signature: test`** (`payment-webhook-security.ts`).
- Legacy per-provider `*-mock-signature: test` without mock mode is **rejected**.
- Webhook payloads and secrets are not logged.

### 4.2 Database privilege boundary

- HTTP webhooks use `PaymentWebhookRequestRunner`: `BEGIN` → **`SET LOCAL ROLE bomi_payment_webhook`** → `commerce_apply_payment_provider_event` only → `COMMIT`/`ROLLBACK`.
- `bomi_payment_webhook` has **no** direct `INSERT`/`UPDATE` on payment or order tables; mutations occur inside SECURITY DEFINER `bomi_payment_owner` functions.
- Operator/storefront paths remain on `bomi_app` with RLS + DEFINER helpers (`commerce_create_payment_intent`, `commerce_configure_storefront_payment`).
- **`0041`** restores `GRANT bomi_payment_webhook TO bomi_app` (revoked in `0037`) for transaction-local role assumption only.
- **`0042`** allows signed storefront sessions (`bomi.storefront_id`) to read intents for checkout polling; no direct DML.

### 4.4 Integration verification (17 Dec 2026)

| Check | Result |
|-------|--------|
| Payment Jest (security + adapters) | 23 passed |
| `test:sc-pay-wp2-webhook-role-disposable` | 4/4 |
| `test:sc-pay-wp2-http-disposable` | **10/10 verified** 17 Dec 2026 (permission_denied, signed catalogue/delivery/geography probes; disposable seed includes catalogue capability) |
| `test:sc-pay-wp1-disposable` | 37/37 |

### 4.3 General

- Tenant/storefront scope from session + RLS; configure via `commerce_configure_storefront_payment`.
- Intent amounts from order rows inside `commerce_create_payment_intent`.
- Duplicates return `duplicate_ignored`; terminal downgrade → `rejected_terminal_conflict`.
- Provider enablement config redacts `*secret*` keys in operator GET responses.

## 5. Tests (local)

| Suite | Command |
|-------|---------|
| Payment Jest unit | `pnpm exec jest apps/server/src/modules/commerce/application/payment-*.spec.ts apps/server/src/modules/commerce/application/*adapter*.spec.ts` |
| Webhook security unit | `payment-webhook-security.spec.ts` |
| WP2 webhook role disposable | `pnpm test:sc-pay-wp2-webhook-role-disposable` |
| WP2 HTTP integration | `pnpm test:sc-pay-wp2-http-disposable` |
| WP1 disposable | `pnpm test:sc-pay-wp1-disposable` (37 checks) |

HTTP integration covers: operator configure, permission denial, intent amount from order, idempotency, mock webhook ingest, signature rejection, duplicate events, provider mismatch, no downgrade after `paid`.

## 6. Remaining owner gates

- Hosted deploy (Render/Vercel) with env secrets.
- Real Paystack/Moniepoint sandbox/live API calls and webhook subscriptions.
- Operator/customer UI beyond API exposure.
- Payment notification templates (SC-NOT H6).
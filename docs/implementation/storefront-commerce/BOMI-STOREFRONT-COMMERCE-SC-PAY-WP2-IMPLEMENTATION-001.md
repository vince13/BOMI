# BOMI Storefront Commerce — SC-PAY WP2 implementation 001

**Status:** **LOCAL IMPLEMENTATION** (mock-only provider I/O; no hosted DB/deploy)  
**Baseline:** `906f4a4` WP1 + `0040` hosted verified  
**Date:** 17 December 2026

## 1. Scope delivered

| Area | Summary |
|------|---------|
| WP2-A | Operator payment configuration, registry read, checkout preview, order-provider discovery |
| WP2-B | Storefront-signed payment intent create/status (server-derived amounts) |
| WP2-C | `mock`, **Moniepoint** (POS/terminal/transfer only), **Paystack** (simulated online init) adapters |
| WP2-D | Webhook route with signature verification → `bomi.commerce_apply_payment_provider_event` |
| WP2-E | Stable `paymentErrorCodes` + HTTP mapping |

**No new SQL migrations** — WP2 uses existing WP1 functions and RLS only.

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
| POST | `/:provider` | Provider signature (mock headers or env secrets) |

## 3. Provider capabilities and limitations

| Provider | Confirmed in WP2 | Not offered |
|----------|------------------|-------------|
| **Moniepoint** | `pos_push`, `terminal`, `transfer_notification` client instructions; subscription-secret style webhook verify hook | **No** hosted online redirect/modal (distinct from Monnify; `onlineRedirectCheckout` unconfirmed) |
| **Paystack** | Simulated `authorizationUrl` + `charge.success` webhook normalization; HMAC-SHA512 verify when `PAYSTACK_WEBHOOK_SECRET` set | Outbound REST init disabled unless `PAYMENT_ADAPTERS_OUTBOUND_ENABLED=1` (not used in tests) |
| **mock** | Inline mock authorize path | — |

Secrets: `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `MONIEPOINT_WEBHOOK_SECRET` / `MONIEPOINT_SUBSCRIPTION_SECRET` — server env only, never API responses.

## 4. Security

- Tenant/storefront scope from session + RLS; configure via `commerce_configure_storefront_payment`.
- Intent amounts from order rows inside `commerce_create_payment_intent`.
- Webhook: verify before normalize; apply only through DEFINER; duplicates return `duplicate_ignored`; terminal downgrade → `rejected_terminal_conflict`.
- Provider enablement config redacts `*secret*` keys in operator GET responses.

## 5. Tests (local)

- Jest: adapter, registry, eligibility (existing), config validation, webhook registry.
- Disposable WP1 matrix unchanged (`pnpm test:sc-pay-wp1-disposable`).

## 6. Remaining owner gates

- Hosted deploy (Render/Vercel) with env secrets.
- Real Paystack/Moniepoint sandbox/live API calls and webhook subscriptions.
- Operator/customer UI beyond API exposure.
- Payment notification templates (SC-NOT H6).
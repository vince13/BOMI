# BOMI Storefront Commerce — SC-PAY provider capability matrix 001

**Status:** LOCAL DOCUMENTATION — providers not activated  
**Retrieval date:** 17 December 2026  
**Workstream:** SC-PAY WP3  

## 1. Purpose

Evidence-backed capability boundaries for **Moniepoint** (POS product, not Monnify) and **Paystack** before live credential installation. BOMI adapters must fail closed when a capability is unverified or unsupported.

## 2. Sources reviewed

| Provider | Primary documentation | Notes |
|----------|----------------------|--------|
| Paystack | [Transaction Initialize](https://paystack.com/docs/api/transaction/#initialize) | Amount in subunits (kobo) |
| Paystack | [Transaction Verify](https://paystack.com/docs/api/transaction/#verify) | Server-side confirmation required |
| Paystack | [Webhooks](https://paystack.com/docs/payments/webhooks/) | `x-paystack-signature` HMAC-SHA512 on raw body |
| Paystack | [Standard Webhook Signatures](https://paystack.com/docs/payments/webhook-signatures/) (Dec 2025) | `Paystack-Signature` v1 + `whsec_` secrets — **not wired in adapter yet** |
| Moniepoint POS | [Push Payment API](https://docs.pos.moniepoint.com/) (overview) | Distinct from Monnify hosted checkout |
| Moniepoint POS | Teamapt Confluence — Push Payment / merchant status | Retrieved via public index; signature algorithm for webhooks **not independently verified** |

No outbound API calls were made from BOMI during WP3.

## 3. Capability matrix

| Capability | Paystack | Moniepoint (POS) | BOMI adapter (WP3) |
|------------|----------|------------------|-------------------|
| Online redirect / authorization URL checkout | **Verified** (Initialize → `authorization_url`) | **Not verified** for Moniepoint POS product | Paystack: simulated URL only; Moniepoint: **rejected** |
| Inline / modal checkout | Documented (Paystack Popup) | N/A | Paystack: `inline` mode accepted in init metadata only (simulated) |
| POS push | N/A | **Verified** (push transaction API) | Moniepoint: `pos_push` |
| Terminal | N/A | **Verified** (terminal flows in POS docs) | Moniepoint: `terminal` |
| Transfer notification | N/A | **Documented** (subscription webhooks) | Moniepoint: `transfer_notification` |
| Browser redirect = payment success | **No** (must verify/webhook) | **No** | Central state machine only via normalized events |
| Webhook HMAC verification | **Verified** SHA-512 (`x-paystack-signature`) | **Unverified algorithm** in BOMI — placeholder `sha256(body:secret)` until owner confirms with Moniepoint | Fail-closed without secret |
| Transaction verify API | **Verified** `GET /transaction/verify/:reference` | **Verified** merchant status lookup pattern | Parsers implemented; HTTP client **not wired** (outbound gated) |
| Refunds | **Verified** (Paystack Refund API) | **Unverified** in WP3 | Not implemented in WP3 |
| Sandbox | Paystack test keys | Moniepoint sandbox **not confirmed** in WP3 desk research | No sandbox calls made |
| Currency | NGN primary; multi-currency in API | NGN (POS) | Server-derived from order/intent |

## 4. Unresolved questions

### Moniepoint

1. Exact webhook signature header name and HMAC algorithm for POS subscription notifications.
2. Whether any **online** hosted checkout exists under Moniepoint branding separate from Monnify.
3. Sandbox base URL and test merchant onboarding for automated integration tests.

### Paystack

1. Cutover timeline and dual-validation for new `Paystack-Signature` webhook format vs legacy `x-paystack-signature`.
2. Idempotency guarantees for Initialize with duplicate references (document retry behavior in production ops).

## 5. Credential slots (server env only)

| Provider | Outbound | Webhook |
|----------|----------|---------|
| Paystack | `PAYSTACK_SECRET_KEY` | `PAYSTACK_WEBHOOK_SECRET` |
| Moniepoint | Not used in WP3 | `MONIEPOINT_WEBHOOK_SECRET` or `MONIEPOINT_SUBSCRIPTION_SECRET` |
| mock | N/A | `PAYMENT_WEBHOOK_MOCK_MODE=1` + `x-payment-webhook-mock-signature: test` (tests/non-prod only) |

Redaction: `resolveProviderCredentialStatus()` never exposes secret values; configuration API responses remain redacted via existing WP2 validation.

## 6. Activation boundary

This matrix supports **configuration readiness** only. Installing secrets, dashboard webhook URLs, sandbox/live charges, and hosted outbound HTTP require a separate owner authorization after WP3 local completion.
# BOMI Storefront Commerce — SC-PAY provider capability matrix 001

**Status:** LOCAL DOCUMENTATION — providers not activated  
**Retrieval dates:** WP3 17 Dec 2026; WP4 17 Dec 2026  
**Workstream:** SC-PAY WP4  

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
| Webhook HMAC verification | **Verified** `Paystack-Signature` (whsec) + legacy `x-paystack-signature` | **POS contract not published to BOMI** — adapter **fail-closed** (WP4) | Paystack: dual path in code; Moniepoint: reject all (mock mode excepted) |
| Transaction verify API | **Verified** `GET /transaction/verify/:reference` | **Verified** merchant status lookup pattern | Paystack outbound verify when flag on; mock HTTP tests only |
| Refunds | **Verified** (API + webhooks) | **Unverified** | Paystack contract + webhook map; HTTP not executed |
| Sandbox | Paystack test keys | Moniepoint sandbox **not confirmed** in WP3 desk research | No sandbox calls made |
| Currency | NGN primary; multi-currency in API | NGN (POS) | Server-derived from order/intent |

## 4. Unresolved questions

### Moniepoint

1. Exact webhook signature header name and HMAC algorithm for POS subscription notifications.
2. Whether any **online** hosted checkout exists under Moniepoint branding separate from Monnify.
3. Sandbox base URL and test merchant onboarding for automated integration tests.

### Paystack

1. Idempotency guarantees for Initialize with duplicate references (operational runbook).
2. IP allowlist optional hardening (Paystack publishes webhook IPs).

## 5. Credential slots (server env only)

| Provider | Outbound | Webhook |
|----------|----------|---------|
| Paystack | `PAYSTACK_SECRET_KEY` | `PAYSTACK_WEBHOOK_SIGNING_SECRET` (`whsec_`); legacy `PAYSTACK_WEBHOOK_SECRET` or secret key |
| Moniepoint | Not wired in WP4 | `MONIEPOINT_WEBHOOK_SECRET` / `MONIEPOINT_SUBSCRIPTION_SECRET` (does not enable verify until contract confirmed) |
| mock | N/A | `PAYMENT_WEBHOOK_MOCK_MODE=1` + `x-payment-webhook-mock-signature: test` (tests/non-prod only) |

Redaction: `resolveProviderCredentialStatus()` never exposes secret values; configuration API responses remain redacted via existing WP2 validation.

## 6. Activation boundary

Configuration readiness only. See `BOMI-STOREFRONT-COMMERCE-SC-PAY-HOSTED-ACTIVATION-PACKAGE-001.md` for owner gate.

## 7. Moniepoint POS — provider clarification checklist (WP4)

Obtain written confirmation from Moniepoint POS support for:

1. Exact HTTP header name(s) carrying the webhook signature.  
2. HMAC algorithm and digest encoding (hex vs base64).  
3. Signed payload: raw request body bytes vs normalized JSON.  
4. Whether subscription secret from “Get API Secret” matches webhook verification key.  
5. Timestamp / replay protection requirements, if any.  
6. Event ID field for idempotent processing and retry schedule.  
7. Merchant / business ID fields to bind events to the correct storefront configuration.  
8. Sandbox webhook delivery and whether signatures are present in non-production.
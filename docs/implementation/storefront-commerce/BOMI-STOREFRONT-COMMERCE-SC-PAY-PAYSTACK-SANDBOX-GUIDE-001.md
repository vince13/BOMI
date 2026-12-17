# Paystack sandbox setup guide (BOMI)

**Retrieval:** Paystack API docs 17 Dec 2026. **No secrets in this guide.**

## Test vs live

| | Test | Live |
|---|------|------|
| Secret prefix | `sk_test_` | `sk_live_` |
| API host | `https://api.paystack.co` (same URL) | Same |
| BOMI WP5 gate | Requires `PAYSTACK_SANDBOX_MODE=1` + `sk_test_` | **Blocked** in sandbox workstream |

## Amounts and currency

- Initialize/Verify amounts in **subunits** (kobo for NGN).  
- BOMI copies amount from order/intent — never from client checkout overrides.

## Webhooks (test mode)

- Register dashboard URL → `https://<staging-api>/api/v1/commerce/webhooks/payments/paystack`  
- Prefer `Paystack-Signature` + `PAYSTACK_WEBHOOK_SIGNING_SECRET` (`whsec_`).  
- Legacy `x-paystack-signature` acceptable until cutover complete.  
- Test mode retries hourly up to 10 hours (Paystack docs).

## Test cards

Use Paystack documented test cards in **test** checkout only during owner-authorized staging runs. Do not document card numbers in git (link Paystack testing docs).

## Sandbox limitations

- Same API surface; behavior differs by key mode.  
- Refunds may be available in test — confirm during authorized staging plan.  
- IP allowlist optional hardening (Paystack publishes webhook IPs).

## BOMI environment inventory

| Variable | Purpose |
|----------|---------|
| `PAYMENT_ADAPTERS_OUTBOUND_ENABLED` | Master outbound switch |
| `PAYSTACK_SECRET_KEY` | `sk_test_` only for WP5 |
| `PAYSTACK_WEBHOOK_SIGNING_SECRET` | `whsec_` for v1 webhooks |
| `PAYSTACK_SANDBOX_MODE` | Must be `1` for network gate |
| `PAYSTACK_SANDBOX_RUN_ID` | Correlate evidence |
| `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED` | Owner `1` only during approved window |
| `PAYMENT_WEBHOOK_MOCK_MODE` | Must be off on staging sandbox |
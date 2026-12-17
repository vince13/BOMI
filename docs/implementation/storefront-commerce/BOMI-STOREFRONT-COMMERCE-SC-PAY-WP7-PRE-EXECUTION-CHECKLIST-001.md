# SC-PAY WP7 — Pre-execution technical checklist

**Status:** Confirmed against code at `5d28b13` (documentation only; no execution).  
**Regression evidence:** WP6.1 disposable 37/37, 4/4, 10/10; payment Jest 154 passed.

| Control | Confirmed | Implementation / test reference |
|---------|-----------|--------------------------------|
| `sk_live_` rejected for sandbox outbound | Yes | `paystack-sandbox-guard.ts` → `classifyPaystackSecretKey`; `paystack-sandbox-guard.spec.ts` |
| Only `https://api.paystack.co` allowed | Yes | `assertPaystackUrlAllowed`; `PAYSTACK_API_HOST` |
| Sandbox mode mandatory | Yes | `PAYSTACK_SANDBOX_MODE=1`; `assertPaystackNetworkOutboundAllowed` |
| Unique run ID mandatory | Yes | `PAYSTACK_SANDBOX_RUN_ID` regex 8–64 chars |
| Explicit execution authorization | Yes | `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED=1` |
| Expiry mandatory when authorized | Yes | `PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT` unix seconds |
| Window ≤ 7200s when start+expiry both set | Yes | `PAYSTACK_SANDBOX_MAX_WINDOW_SECONDS`; spec |
| Outbound disabled by default | Yes | `payment-env.ts` `PAYMENT_ADAPTERS_OUTBOUND_ENABLED !== "1"` |
| Staging: webhook mock mode off (operator) | Documented | `PAYMENT_WEBHOOK_MOCK_MODE` unset/`0`; mock only with header + env in disposable tests |
| Paystack v1 signature on raw body | Yes | `paystack-webhook-signature.ts` `verifyPaystackSignatureV1` |
| No v1→legacy downgrade on failed v1 | Yes | `verifyPaystackWebhook`; `paystack-webhook-signature.spec.ts` |
| Duplicate webhook idempotent | Yes | WP1 disposable `duplicate_ignored` |
| No re-init for non-`created` intent | Yes | `payments.ts` `createPaymentIntent` |
| No secrets in git | Yes | `.env.example` placeholders only; `redactPaystackEvidence` |

**No code changes required for WP7 preflight.**
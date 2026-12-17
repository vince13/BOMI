# Paystack initialization idempotency and retry runbook

**Audience:** Operators and engineers during sandbox/live Paystack checkout.  
**WP5:** Preparation only — no external execution in this document.

## 1. Reference pinning

1. BOMI creates `commerce_payment_intents` with a server-generated `provider_reference` before provider Initialize.  
2. Paystack Initialize **must** use that reference.  
3. Storefront `Idempotency-Key` maps to one BOMI intent (`commerce_create_payment_intent` ON CONFLICT).

## 2. Safe retries

| Situation | Action |
|-----------|--------|
| Same `Idempotency-Key` | Return existing intent; **do not** call Paystack Initialize if status ≠ `created` (WP5 server behavior). |
| Network timeout after Initialize POST | **Verify** `GET /transaction/verify/:reference` before retrying Initialize. |
| Paystack duplicate reference error | Verify; do not mint new reference or second intent. |
| Initialize succeeded, client lost `authorization_url` | Poll storefront intent status; re-run verify; do not re-Initialize. |
| Intent `requires_action` / `processing` | Verify + webhook only. |

## 3. Prohibited

- Creating a second Paystack transaction for one checkout.  
- Treating browser redirect as success.  
- Retrying Initialize with a **new** reference for the same order without operator cancellation flow.

## 4. Recovery checklist

1. Note `provider_reference` from operator or storefront intent API.  
2. Server verify (outbound gated + sandbox authorized when on staging).  
3. Compare amount/currency to intent row.  
4. If verified success → ensure webhook or apply verification path ran.  
5. If not found and status `created` → single Initialize retry with **same** reference.  
6. Escalate if verify and webhook disagree (preserve evidence).

See `paystack-init-idempotency.ts` for `paystackInitializeRecoverySteps()`.
# SC-PAY — Refund and reconciliation matrix

**Date:** 17 December 2026

| Capability | Paystack | Moniepoint POS | BOMI WP4 |
|------------|----------|----------------|----------|
| Full refund API | Documented | Unverified | Contract only; HTTP not executed |
| Partial refund | Documented | Unverified | Contract only |
| Refund webhooks | `refund.pending/processed/failed` | Unverified | Paystack event → `refund_pending` normalization |
| Reversal | Transfer/dispute separate | Unverified | Via provider events only |
| Unknown transaction refund | Provider rejects | — | `mismatch` / unsupported in tests |
| Duplicate refund idempotency | Provider-dependent | — | Operator idempotency keys required at API layer (future tranche) |
| Reconciliation | Verify API + webhooks | Merchant status + webhooks (when verified) | Parsers + `applyVerificationToDatabase` |

Unsupported operations return explicit `unsupported` or fail-closed — no simulated refund success.
# Migration impact assessment 001

## Proposed migrations (not authored in this mandate)

| ID | Change | Risk | Rollback |
|----|--------|------|----------|
| **0043** | `commerce_business_payment_connection` + events | Medium | Drop tables; disable feature flag |
| **0044** | `commerce_business_payment_connection_secret` | High (secrets) | Revoke all; restore backup |
| **0045** | `commerce_payment_intents.connection_id` FK nullable → required for new intents | Medium | Nullable keeps old rows valid |
| **0046** | `commerce_orders.payment_method` + optional `payment_policy_version` | Medium | Default `not_required` backfill |
| **0047** | Enablement `connection_id` FK | Low | Nullable during transition |
| **0048** | Permission `commerce.payment.connect` | Low | Seed only |

## Safe migration approach

1. Additive columns nullable first; deploy app reading both env and connection.
2. Backfill **no** production secrets in migration — connections created via operator UI.
3. WP7 staging: optional row `platform_sandbox_paystack` connection pointing to Render env (transitional).
4. Apply on staging with backup gate (same as WP7 Gate B discipline).
5. Verify: `db:verify-sc-pay-wp1` extended; new `db:verify-sc-pay-conn-01`.

## No migration needed (initial INT-01 slices)

- Customer BFF routes (web only).
- Operator UI read-only registry until connections exist.
- Fulfilment gate in `orders.ts` if `payment_method` column exists — else blocked.

## Preserved objects

Do **not** rewrite `007` apply function semantics — extend inputs only if required (prefer app-layer guards first for fulfilment).
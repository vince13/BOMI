# Provider gap assessment 002

## Paystack

| Area | Current | Gap | Evidence |
|------|---------|-----|----------|
| Credentials | Platform `PAYSTACK_SECRET_KEY` / `whsec` | Per-business connection storage | `payment-env.ts` |
| Initialize | Adapter + outbound guard | Wire `ConnectionContext` | `paystack-adapter.ts`, `paystack-sandbox-guard.ts` |
| Webhook | Global secret | Per-connection `whsec` resolution | `ingestPaymentProviderWebhook` |
| Sandbox WP7 | Platform test keys on Render | Compatible as **transitional** profile only | WP7 run log Gate A |
| Subaccounts / split | Declared in registry | Map to business settlement OD | `0039` capabilities jsonb |
| Refunds | Webhook normalize refund_pending | No order `refunded`; no outbound refund | `paystack-adapter.ts`, `007` |

**Preserve:** sandbox guards, v1 signature, idempotency, disposable tests.

**Required evidence before live per business:** owner supplies keys; connection verify calls Paystack `transaction/verify` or balance API (desk-check spec); webhook test ping per connection.

## Moniepoint (not Monnify)

| Area | Current | Gap | Evidence |
|------|---------|-----|----------|
| Checkout modes | pos_push, terminal, transfer_notification | **V** initialize payloads | `moniepoint-adapter.ts` |
| Online redirect | Explicitly false | Do not enable until product proof separate from Monnify | adapter + registry |
| Webhook crypto | **Fail-closed** | Official POS signature contract + docs | `moniepoint-webhook-security.ts` |
| Outbound verify | inconclusive | HTTP status API when owner provides contract | `verifyTransaction` |
| Credentials | Env `MONIEPOINT_WEBHOOK_SECRET` only | Connection secrets + outbound keys | `payment-credentials.ts` |
| Merchant lifecycle | None | Connection onboarding UI + audit | — |

**Evidence needed (owner/ops):** primary Moniepoint POS developer documentation (header names, HMAC input, subscription setup); test merchant; sample webhook payloads; confirmation settlement account is business-owned.

## Future provider (e.g. Flutterwave)

Registry seed exists (`0039` flutterwave row) but adapter **Unimplemented** in registry pattern (`payment-provider-registry.ts`). Add adapter + connection schema fields without altering apply function.

## Webhook URL strategy

| Approach | Pros | Cons |
|----------|------|------|
| Single URL per provider (current) | Simple dashboard | Must disambiguate merchant via payload |
| URL includes connection id | Clear secret mapping | Many dashboard registrations |

**Recommendation:** single URL + connection resolution (ADP-05); document exception if Moniepoint requires per-device URL.
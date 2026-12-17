# Provider capability matrix 002

**Supersedes narrative priority** in matrix 001 for architecture sequencing (001 evidence links still valid).

Legend: **V** verified in code/tests | **P** partial | **U** unverified/blocked | **N** not supported

| Capability | Mock | Paystack | Moniepoint | Notes |
|------------|------|----------|------------|-------|
| Online redirect checkout | N | **V** (`redirect` mode, `paystack-outbound.ts`) | **U/N** (`onlineRedirectCheckout: unconfirmed_separate_from_monnify`) | Moniepoint adapter rejects `redirect` |
| Embedded/modal checkout | P | **P** (`inline` declared) | N | Web UI absent for all |
| POS push | N | N | **V** (`moniepoint-adapter.ts`) | Simulated client payload |
| Physical terminal | N | N | **V** | Same |
| Bank transfer initiation | N | P (Paystack methods) | N | |
| Transfer notification | N | N | **V** (`transfer_notification` mode) | |
| Payment verification (pull) | N | **V** parser (`paystack-verification.ts`); HTTP not exposed | **U** (`verifyTransaction` inconclusive) | |
| Webhook verification | P (mock header) | **V** v1 + legacy (`paystack-webhook-signature.ts`) | **U** fail-closed (`moniepoint-webhook-security.ts`) | |
| Refunds | N | P contracts only | **U** adapter_gated | |
| Settlement reporting | N | P (subaccount fields) | **U** `unverified_pos_platform` | |

## Checkout exposure rule

Storefront offers method **only if**:

1. Order payment method requires online/POS/etc.
2. Storefront enablement on.
3. Business connection `active` with verified capability.
4. Registry + adapter `supportsCapability` true.

## Moniepoint priority (product)

For businesses preferring Moniepoint (e.g. D Sams operations):

- **Phase A:** POS push / terminal / transfer_notification with connection onboarding + fail-closed webhooks until signature contract evidenced.
- **Phase B:** Paystack redirect for businesses choosing online card — parallel adapter path, same checkout shell.

## Environment column

| Provider | Test | Live |
|----------|------|------|
| Paystack | `sk_test_` + sandbox guards | Separate connection + owner approval |
| Moniepoint | TBD official sandbox evidence | OD-MONIE-01 |
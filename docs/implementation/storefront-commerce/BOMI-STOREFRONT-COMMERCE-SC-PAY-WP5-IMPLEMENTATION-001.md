# SC-PAY WP5 implementation 001

**Status:** **PAYSTACK SANDBOX VALIDATION PREPARED — EXTERNAL EXECUTION NOT YET AUTHORIZED**  
**Baseline:** `5396b12d0e2de48beb761c6e617369703699a052`  
**Date:** 17 December 2026  

## Delivered

| Area | Summary |
|------|---------|
| Sandbox guards | `paystack-sandbox-guard.ts` — `sk_test_` only, host allowlist, execution authorization |
| Harness | `paystack-sandbox-harness.ts` + `pnpm test:sc-pay-wp5-paystack-sandbox-harness` precheck script |
| Idempotency | `paystack-init-idempotency.ts` + skip re-Initialize when intent status ≠ `created` |
| Outbound | Network gated behind sandbox mode, run id, and `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED` |
| Docs | Sandbox guide, staging test plan, authorization proposal, idempotency runbook |

## Official sources

- https://paystack.com/docs/api/transaction/#initialize (17 Dec 2026)  
- https://paystack.com/docs/payments/webhooks/ (signature + retry behavior)

## Tests (17 Dec 2026)

| Command | Result |
|---------|--------|
| Jest `commerce/application` | **152 passed** (31 suites) |
| `test:sc-pay-wp1-disposable` | **37/37** |
| `test:sc-pay-wp2-webhook-role-disposable` | **4/4** |
| `test:sc-pay-wp2-http-disposable` | **10/10** |
| `test:sc-pay-wp5-paystack-sandbox-harness` | Precheck **blocked** (expected without credentials) |
| `pnpm typecheck` | **PASS** |

## Related

- `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-AUTHORIZATION-PROPOSAL-001.md`  
- `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-STAGING-TEST-PLAN-001.md`  
- `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-INIT-IDEMPOTENCY-RUNBOOK-001.md`
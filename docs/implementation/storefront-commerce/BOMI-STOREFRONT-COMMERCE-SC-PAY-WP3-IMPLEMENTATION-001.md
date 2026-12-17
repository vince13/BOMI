# BOMI Storefront Commerce — SC-PAY WP3 implementation 001

**Status:** **LOCAL IMPLEMENTATION COMPLETE — PROVIDERS NOT ACTIVATED**  
**Baseline commit:** `18ee7be8d79edcbc4ccb162f6e2b776dbdab58af`  
**Date:** 17 December 2026  
**Prerequisite:** SC-PAY WP1 + WP2 hosted staging acceptance (mock-only webhooks on staging)

## 1. Objective delivered

Provider integration **readiness** for Moniepoint (first) and Paystack (second): capability contracts, credential lifecycle metadata, verification parsers and apply-path, adapter `supportsCapability` / `verifyTransaction` hooks, mock-only tests, operator documentation, and WP2 residual test coverage — **without** outbound provider HTTP, credentials, or hosted migration apply.

## 2. Architecture (unchanged foundations)

- Payment state transitions remain **`bomi.commerce_apply_payment_provider_event`** (WP1).
- Webhooks remain **`PaymentWebhookRequestRunner`** + `SET LOCAL ROLE bomi_payment_webhook` (WP2).
- Amounts and currency are taken from persisted intents/orders, never from client overrides.
- Outbound adapters remain gated by **`PAYMENT_ADAPTERS_OUTBOUND_ENABLED=1`** (off in tests and staging mock posture).

## 3. New / extended application modules

| Module | Role |
|--------|------|
| `payment-provider-errors.ts` | Unsupported/configuration error types + classification |
| `payment-credentials.ts` | `resolveProviderCredentialStatus()` — missing slots, no secret leakage |
| `paystack-verification.ts` | Parse Paystack verify API payloads → normalized events |
| `moniepoint-verification.ts` | Parse Moniepoint merchant status payloads |
| `payment-verification.ts` | `verifyTransactionWithAdapter`, `applyVerificationToDatabase` → existing `applyNormalizedProviderEvent` |
| `payment-types.ts` | `TransactionVerification*` types; optional adapter methods |
| `paystack-adapter.ts` | `supportsCapability`, `verifyTransaction` (inconclusive until owner wires HTTP) |
| `moniepoint-adapter.ts` | Conservative capabilities; redirect rejected |
| `payment-adapters.ts` | Mock adapter capability + verification stubs |

## 4. Credential lifecycle (design)

1. **Resolution:** Environment variables only on the API server; per-provider slots documented in capability matrix.
2. **Separation:** Paystack API secret vs webhook secret; Moniepoint subscription/webhook secret only in WP3 (no POS API key wired).
3. **Rotation:** Update env vars / Render secrets → redeploy; no dual-secret grace in code (webhook fail-closed until new secret set).
4. **Missing credentials:** Webhooks rejected; outbound init remains simulated/disabled; `resolveProviderCredentialStatus` surfaces `missing[]` for operators without values.
5. **Redaction:** No secrets in logs, Jest output, webhook traces, or HTTP configuration responses.

## 5. Verification and reconciliation

| Scenario | Behavior |
|----------|----------|
| Verify returns success with matching amount/currency/reference | `applyVerificationToDatabase` → `applyNormalizedProviderEvent` |
| Pending / processing | Outcome `pending`; no terminal transition |
| Failed | Outcome `failed`; no success inference |
| Amount/currency/reference mismatch | `payment_state_conflict`; event not applied |
| Duplicate / out-of-order webhooks | Unchanged WP1 duplicate and terminal protections |
| Outbound disabled | `inconclusive` + `investigationHint` (use webhook or enable outbound under separate auth) |
| Redirect / timeout / unverified client callback | **Never** success |

HTTP verify clients for Paystack/Moniepoint are intentionally **not connected** in WP3; parsers are unit-tested for when owner enables outbound.

## 6. Security

- WP2 fail-closed webhook verification preserved.
- No static mock-signature bypass added for production paths.
- Moniepoint webhook digest remains **placeholder** until official algorithm confirmed (documented in matrix).

## 7. Tests (mock-only)

### New unit coverage

- `paystack-verification.spec.ts`, `moniepoint-verification.spec.ts`
- `payment-credentials.spec.ts`, `payment-provider-errors.spec.ts`
- `payment-verification.spec.ts`
- Extended `paystack-adapter.spec.ts`, `moniepoint-adapter.spec.ts`

### WP2 residual closure

1. **Permission denial:** HTTP disposable test asserts `403` with `code: permission_denied` for operator without `commerce.payment.%` grants.
2. **Public API probes:** Signed catalogue, delivery, and geography probes in `storefront-payments-http-database.spec.ts` (disposable Docker). Local template env sync: `pnpm test:sc-pay-wp3-local-template-env` writes `.local/storefront-template.env` from `STOREFRONT_TEMPLATE_*` in `.env.local`; `hosted-storefront-focused-staging-regression.mjs` loads that file for staging probes when credentials exist.

### Regression commands (run before commit)

```bash
pnpm exec jest apps/server/src/modules/commerce/application --runInBand
pnpm test:sc-pay-wp1-disposable
pnpm test:sc-pay-wp2-webhook-role-disposable
pnpm test:sc-pay-wp2-http-disposable
pnpm typecheck
pnpm lint
```

### Evidence (17 Dec 2026 run)

| Command | Result |
|---------|--------|
| `pnpm exec jest apps/server/src/modules/commerce/application --runInBand` | **24 suites passed** (1 skipped), **128 tests passed**, 11 skipped |
| `pnpm test:sc-pay-wp1-disposable` | **37/37 PASS** |
| `pnpm test:sc-pay-wp2-webhook-role-disposable` | **4/4 PASS** |
| `pnpm test:sc-pay-wp2-http-disposable` | **Blocked on runner:** Docker Postgres init failed (`No space left on device`); prior run before catalogue-path fix reported **9/10** (catalogue signature path corrected to match integration test). Re-run when disk available. |
| `pnpm typecheck` | **PASS** (all workspace packages) |
| `pnpm lint` (root) | Pre-existing monorepo ESLint debt; **WP3-touched commerce modules** pass scoped `eslint` |

Document any intentional skips in test output (none expected for WP3 disposable paths when Docker is healthy).

## 8. Migrations

**None prepared.** WP3 does not require schema changes beyond WP1/WP2 (`0037`–`0042`).

## 9. Deferred (requires separate authorization)

| Item | Reason |
|------|--------|
| Outbound Paystack Initialize / Verify HTTP | `PAYMENT_ADAPTERS_OUTBOUND_ENABLED` + live/test keys |
| Outbound Moniepoint POS status HTTP | Owner credentials + confirmed base URL |
| Paystack `Paystack-Signature` v1 webhook parser | Dashboard `whsec_` installation |
| Moniepoint webhook HMAC alignment | Official signature spec |
| Render/Vercel secret installation | Hosted ops |
| Sandbox/live transactions | Provider activation |
| Refund/reversal adapters | Post-activation feature tranche |

## 10. Related documents

- `BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-CAPABILITY-MATRIX-001.md`
- `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP2-IMPLEMENTATION-001.md`
- `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP2-HOSTED-STAGING-ACTIVATION-001.md`
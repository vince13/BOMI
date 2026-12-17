# BOMI Storefront Commerce — SC-PAY WP4 implementation 001

**Status:** **PROVIDER INTEGRATION READINESS COMPLETE — PROVIDERS NOT ACTIVATED**  
**Baseline:** `4af0533424c74a73bd39ec24395c39cd12c3dc62`  
**Date:** 17 December 2026  

## 1. Objective

Close Paystack webhook/verification contracts, implement gated outbound HTTP (mock-tested only), remove unsafe Moniepoint placeholder verification, add refund/reconciliation contracts, operational onboarding, and a hosted activation package — **without** credentials, provider HTTP, or hosted deploy.

## 2. Paystack — signature conclusion

| Mode | Header | Algorithm | Key | Replay |
|------|--------|-----------|-----|--------|
| Current (preferred) | `Paystack-Signature` | HMAC-SHA512 of `t + "." + rawBody` | `whsec_` signing secret | 300s window on `t` |
| Legacy | `x-paystack-signature` | HMAC-SHA512(raw body) | Secret key (or `PAYSTACK_WEBHOOK_SECRET`) | None |

**Implementation:** `paystack-webhook-signature.ts` — if `Paystack-Signature` is present, verification **must** succeed via `whsec_` (no downgrade to legacy on failure).

**Sources:** [Paystack Webhooks](https://paystack.com/docs/payments/webhooks/) (retrieved 17 Dec 2026).

## 3. Moniepoint — signature conclusion

**Fail-closed.** WP3 placeholder `sha256(body:secret)` removed. POS subscription signing (header, canonical bytes, algorithm) **not** established from primary docs (`docs.pos.moniepoint.com` 403; Confluence login-required).

**Do not** apply Monnify `monnify-signature` (separate product). See provider clarification checklist in capability matrix §7.

## 4. Outbound integration

| Provider | Local HTTP | Gate | Tests |
|----------|------------|------|-------|
| Paystack Initialize / Verify | `paystack-outbound.ts` | `PAYMENT_ADAPTERS_OUTBOUND_ENABLED=1` + `PAYSTACK_SECRET_KEY` | Mock `setPaystackHttpClientForTests` |
| Moniepoint | Not implemented | N/A | POS push/status HTTP not wired |

Default remains simulated initialize when outbound off.

## 5. Refunds and reconciliation

- `payment-refunds.ts` — neutral contracts; Paystack refund **webhook** event mapping; Paystack refund HTTP throws unsupported until activation; Moniepoint refunds `unsupported`.
- Verification/reconciliation unchanged: server-side verify parser + `commerce_apply_payment_provider_event`.

## 6. Security

- Constant-time signature compares (Paystack).
- Moniepoint secrets in env do **not** enable webhook acceptance.
- `resolveProviderCredentialStatus`: Moniepoint `webhookReady: false` until contract confirmed.

## 7. Tests (evidence — 17 Dec 2026)

| Command | Result |
|---------|--------|
| `pnpm exec jest apps/server/src/modules/commerce/application --runInBand` | **28 passed** (1 skipped), **142 tests passed** |
| `pnpm test:sc-pay-wp1-disposable` | **37/37** |
| `pnpm test:sc-pay-wp2-webhook-role-disposable` | **4/4** |
| `pnpm test:sc-pay-wp2-http-disposable` | **10/10** |
| `pnpm typecheck` | **PASS** |

## 8. Migrations

None prepared.

## 9. Related documents

- `BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-CAPABILITY-MATRIX-001.md` (WP4 update)
- `BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-ONBOARDING-GUIDE-001.md`
- `BOMI-STOREFRONT-COMMERCE-SC-PAY-HOSTED-ACTIVATION-PACKAGE-001.md`
- `BOMI-STOREFRONT-COMMERCE-SC-PAY-REFUND-RECONCILIATION-MATRIX-001.md`
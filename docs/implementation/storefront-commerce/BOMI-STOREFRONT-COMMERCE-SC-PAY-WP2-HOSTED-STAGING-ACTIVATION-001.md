# SC-PAY WP2 — Hosted staging activation

**Status:** **HOSTED STAGING ACTIVATED** (mock-only verification; not live payments)  
**Authorization:** Owner 17 December 2026  
**Code:** `adb77e649c1ee6d5422529a02ae47bb64938fdd4`  
**API:** `https://bomi-gtxf.onrender.com`  
**Database:** Supabase staging `wadhuazwjgyvdcfceunu` (postgres)

## 1. Backup (pre-migration)

| Field | Value |
|-------|--------|
| Path | `.local/backups/bomi-staging-sc-pay-wp2-pre-0041-0042-2026-12-17T00-20-11Z.dump` |
| Size | 3 114 362 bytes (~2.97 MiB) |
| Format | `pg_dump -Fc` (gzip inside custom archive) |
| TOC | 3 489 entries (`pg_restore -l` verified) |
| PostgreSQL | 17.12 (hosted) |
| Prior WP1 backups | Retained unchanged |

## 2. Migrations `0041` + `0042`

| Migration | Effect |
|-----------|--------|
| `0041_storefront_payment_webhook_role_membership.sql` | `GRANT bomi_payment_webhook TO bomi_app` (SET LOCAL ROLE only) |
| `0042_storefront_payment_intent_storefront_rls.sql` | Storefront credential SELECT on `commerce_payment_intents` |

**Execution note:** The apply runner uses a single transaction with in-transaction `verifyScPayWp2`. Early attempts rolled back while the verifier was adjusted (SAVEPOINT for webhook probe). **Post-apply verification** (`pnpm db:verify-sc-pay-wp2`, `pnpm db:verify-sc-pay-wp1-ownership`) reports **`ok: true`** with `wp2_0041_app_webhook_member`, `wp2_webhook_no_intent_select`, `wp2_0042_storefront_intent_policy`, and full WP1 matrix intact. Idempotent re-apply correctly refuses when effects are already present.

**Rollback:** `database/migrations/rollback/0041_*.sql`, `0042_*.sql`.

## 3. Render deploy

| Deploy | Commit | Status |
|--------|--------|--------|
| `dep-dchinmk0916s73dd5v5g` | `adb77e6` | live (temporary `PAYMENT_WEBHOOK_MOCK_MODE=1` for verification) |
| `dep-dchiq4pksfps7399rmt0` | `adb77e6` | live (mock mode cleared after verification) |

Auto-deploy from `main` already matched `adb77e6` before env-only redeploys.

## 4. Post-migration database verification

- `pnpm db:verify-sc-pay-wp2` — **pass** (WP1 + WP2 checks)
- `pnpm db:verify-sc-pay-wp1-ownership` — **pass**

## 5. Hosted mock-only HTTP verification

`pnpm test:hosted-sc-pay-wp2-staging` — **19/19 pass** (`stamp=wp2mxqto56b`):

Operator registry/configure, tenant isolation on configure, checkout preview, server-derived intent amount/currency, idempotency, intent poll, unsigned webhook **401**, mock webhook apply + duplicate replay, amount mismatch, stale failure after `paid`, synthetic cleanup, ephemeral credential revoked.

**Mock-mode window:** `PAYMENT_WEBHOOK_MOCK_MODE=1` set on Render only for verification deploy `dep-dchinmk…`; cleared on deploy `dep-dchiq4…`. Post-check: `POST …/webhooks/payments/mock` without header → **401**.

**Mock-mode security (residual risk):** While enabled, any caller who knows the public static header `x-payment-webhook-mock-signature: test` could post mock events to the public URL. There is **no IP allowlist** in the current implementation. Mock mode must remain **off** on staging except brief verification windows. **Final state:** env key present with empty value (not `1`) — fail-closed.

## 6. Regression

`pnpm test:hosted-storefront-focused-regression` — **pass** (includes `commerce_payment_openapi` paths=7; SC-NOT / SC-ORD reads unchanged).

## 7. Payment-related Render env (values redacted)

| Key | State |
|-----|--------|
| `PAYMENT_WEBHOOK_MOCK_MODE` | Cleared (not `1`) |
| `PAYSTACK_*` / `MONIEPOINT_*` | **Not configured** |
| `PAYMENT_ADAPTERS_OUTBOUND_ENABLED` | **Not set** (outbound disabled) |
| `STOREFRONT_CREDENTIAL_KEYS` | Configured (required for credential issuance) |
| `NOTIFICATION_*_PROVIDER` | `mock` |

## 8. Acceptance boundary

Staging activation and mock-only verification complete. **Does not** authorize real providers, sandbox/live API calls, or customer payments.
# SC-PAY INT-01 implementation completion report 001

**Status:** COMPLETE (repository / disposable only)  
**Authorization:** OD-INT-01 — owner record commit `c4c1ce4e2b8d14a9abfa33e5d1dd8fd83ee03832`  
**Scope:** [INT-01-SCOPE-REVISION-002](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-01-SCOPE-REVISION-002.md)

## 1. Git SHAs

| | SHA |
|---|-----|
| **Start (authorized baseline)** | `c4c1ce4e2b8d14a9abfa33e5d1dd8fd83ee03832` |
| **Final (this implementation)** | _see `git rev-parse HEAD` after merge commit_ |

## 2. Commits and files changed

Single implementation commit on top of owner approval baseline (local workspace). Major paths:

- `database/migrations/0043`–`0048` — connections, secrets, intents, policy, enablements, permissions
- `database/functions/008_payment_connections.sql` — connection CRUD, webhook lookup, OD-PAY-01 intent/apply updates
- `database/policies/033_commerce_payment_connections_rls.sql`
- `apps/server/` — payment connections, webhook verify, policy, operations, orders gates, commerce API routes
- `apps/web/` — operator Payments UI (INT-01b)
- `packages/validation`, `packages/contracts` — payment methods, connection/reconcile schemas, permission codes
- `scripts/database/` — `sc-pay-conn-disposable-test.mjs`, schema bundle exports, WP1/WP2 alignment

## 3. Features by work package

| WP | Delivered |
|----|-----------|
| **INT-01a** | Business connection tables; encrypted secret storage; create/revoke/mock-activate; audit events; `commerce.payment.connect`; mock connections; WP7 env fallback preserved in webhook verifier |
| **INT-01a2** | Reference peek → intent → `connection_id` → per-connection webhook secret payloads (24h revoked grace); fail-closed Moniepoint prod verify unchanged |
| **INT-01b** | Operator Payments page, sub-nav, `commerce-payments.ts` client helpers |
| **INT-01c** | Six `payment_method` values; COD business/storefront policy tables; prepaid fulfilment gate on status advance; intent supersede; late-success review on apply; no auto order fail on intent failed |
| **INT-01d–e** | Order `paymentMethod` on create; existing storefront intent BFF unchanged; server-authoritative payment state on orders/guest views |
| **INT-01f** | `paymentMethod` + `paymentStatus` on operator/guest order views |
| **INT-01g** | `payments/reconcile`, `payments/exception`, `late-success-reviews` HTTP; `commerce.payment.exception` audited |
| **INT-01h** | `test:sc-pay-conn-disposable`; WP1 + WP2 disposable regression; typecheck clean |

## 4. Migrations and schema

| File | Purpose |
|------|---------|
| 0043 | `commerce_business_payment_connection` (+ events) |
| 0044 | `commerce_business_payment_connection_secret` |
| 0045 | `commerce_payment_intents.connection_id` + one non-terminal index |
| 0046 | `payment_method`, COD policy, `commerce_payment_late_success_review` |
| 0047 | enablement `connection_id` |
| 0048 | `commerce.payment.connect`, `commerce.payment.exception` |
| 008 | SECURITY DEFINER functions |
| 033 | RLS (secrets deny-all) |

Apply order: base storefront commerce → `STOREFRONT_COMMERCE_SC_PAY_WP1_FILES` → `STOREFRONT_COMMERCE_SC_PAY_INT01_FILES`.

## 5. Credential and webhook security

- Secrets stored as AES-256-GCM JSON (`PAYMENT_CREDENTIAL_KEY` / `PAYMENT_CREDENTIAL_KEYS`); never returned from list APIs; fingerprint only on mock activate.
- `commerce_business_payment_connection_secret`: FORCE RLS, no SELECT policy for `bomi_app`.
- Webhook: resolve intent by `(provider, provider_reference)` then load encrypted payloads via `commerce_payment_webhook_secret_payloads`; Paystack verify uses connection secrets first, then transitional platform env.
- Moniepoint: `verifyMoniepointPosWebhook` remains **fail-closed** for production.
- Revoked connection: webhook audit `commerce.payment.revoked_connection_webhook`; checkout init blocked for `degraded`/`revoked`/`expired`.

## 6. Disposable migration results

| Suite | Result |
|-------|--------|
| `pnpm test:sc-pay-conn-disposable` | **5/5 PASS** |
| `pnpm test:sc-pay-wp1-disposable` | **37/37 PASS** |
| `pnpm test:sc-pay-wp2-http-disposable` | **10/10 PASS** (Jest HTTP) |

## 7. Typecheck / lint / build

| Gate | Result |
|------|--------|
| `pnpm typecheck` | **PASS** (workspace) |
| `pnpm lint` | Not re-run full monorepo (pre-existing noise in unrelated paths); server/web packages typecheck clean |
| Production build | Not executed in this bounded pass |

## 8. UI and E2E

- Operator Payments UI wired to commerce connection endpoints (list/create/mock-activate/revoke).
- Playwright mock checkout spec: **deferred** (INT-01h partial); customer checkout UX extension in `StorefrontExperience` remains incremental on existing intent API.

## 9. Known limitations and residual risks

- Customer-facing checkout payment step (method selection, poll/return) not fully surfaced in PWA UI — API and order `paymentMethod` support in place.
- Hosted/WP7 env credentials and Paystack transitional profile not migrated into connection rows automatically.
- Moniepoint online redirect not advertised; POS production webhooks remain blocked pending OD-MONIE-01 evidence.
- `commerce_payment_exception` does not alone bypass fulfilment gate without separate operator policy (by design).

## 10. Hosted / provider boundary

**Confirmed:** No hosted Supabase SQL, Render/Vercel deploy, provider credential install, API calls, webhook registration, or live/synthetic transactions.

## 11. Excluded directories

**Confirmed:** `DSams Oven & Table/` and `zList` were not modified.

## 12. Stop condition

This report completes **OD-INT-01** repository implementation. **Do not** apply hosted migrations, deploy, configure credentials, register webhooks, or execute WP7 gates without separate owner authorization.
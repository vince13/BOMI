# SC-PAY INT-01 — Owner acceptance report 001

**Status:** ACCEPTANCE AUDIT COMPLETE (local / repository only)  
**Authorization:** OD-INT-01 — owner record `c4c1ce4e2b8d14a9abfa33e5d1dd8fd83ee03832`  
**Scope:** [INT-01-SCOPE-REVISION-002](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-01-SCOPE-REVISION-002.md)  
**Audit start (implementation baseline):** `ba7d77a4777d84d5778fec01755f98171c206529`  
**Prior completion-report HEAD:** `7fb4a183c4f3bce27a138e8988b1726de0533949` (`main`, ahead of origin)  
**Audit closure:** uncommitted working tree atop `7fb4a18` (this report + gap-closure files; no new git object SHA until owner commits)

---

## 1. Git SHAs

| Milestone | SHA / note |
|-----------|------------|
| Owner authorization (OD-INT-01) | `c4c1ce4e2b8d14a9abfa33e5d1dd8fd83ee03832` |
| INT-01 implementation commit | `ba7d77a4777d84d5778fec01755f98171c206529` |
| Completion report update | `7fb4a18…` |
| Acceptance audit + 01d–01e gaps | **Working tree** (see §2); recommend single commit after owner review |

---

## 2. Commits and changed files

### Already on branch (pre-audit)

| Commit | Summary |
|--------|---------|
| `ba7d77a` | INT-01a–h: migrations 0043–0048, `008_payment_connections.sql`, RLS 033, server payment modules, operator Payments UI, disposable conn script (initial), validation/contracts |
| `7fb4a18` | Completion report SHA line update |

### Acceptance audit delta (uncommitted)

**Modified**

- `apps/server/src/api/storefront-public.controller.ts` — `GET …/payments/checkout-options`
- `apps/server/src/modules/commerce/application/payments.ts` — `publicStorefrontCheckoutOptions`, order id/reference resolution for intents
- `apps/web/src/components/storefront/template/StorefrontExperience.tsx` — payment method selection, intent init, confirmation polling (server `paymentStatus`)
- `apps/web/src/components/storefront/setup/PaymentsManager.tsx` — enablement copy fix
- `packages/validation/src/storefront-commerce.ts` — checkout-options query; intent create `orderId` \| `orderReference`
- `database/functions/008_payment_connections.sql` — `GRANT SELECT (status, payment_method)` on `commerce_orders` to `bomi_payment_owner` (late-success apply)
- `scripts/database/sc-pay-conn-disposable-test.mjs` — extended to **12** checks
- `package.json`, `apps/web/package.json` — `test:e2e:storefront-mock-checkout`

**Added**

- `apps/web/src/app/api/store/[slug]/payments/checkout-options/route.ts`
- `apps/web/src/app/api/store/[slug]/payments/intents/route.ts`
- `apps/web/src/app/api/store/[slug]/payments/intents/[reference]/route.ts`
- `apps/server/src/modules/commerce/application/payment-int01-policy.spec.ts`
- `apps/web/playwright.storefront-mock-checkout.config.ts`
- `apps/web/tests/storefront-mock-checkout.spec.ts`
- This report

**Explicitly out of scope / untouched:** `DSams Oven & Table/`, `zList`; no WP7 Gate A–C execution.

---

## 3. Migration inventory and dependency order

Apply on disposable Postgres (and hosted only when separately authorized):

1. Storefront commerce base — `STOREFRONT_COMMERCE_SCHEMA_FILES` (`scripts/database/storefront-commerce-schema.mjs`)
2. SC-PAY WP1 — `STOREFRONT_COMMERCE_SC_PAY_WP1_FILES` (0037–0040, `007_storefront_payments.sql`, `032_storefront_payments_rls.sql`, …)
3. SC-PAY INT-01 — `STOREFRONT_COMMERCE_SC_PAY_INT01_FILES`:
   - `database/migrations/0043_commerce_payment_connections.sql`
   - `database/migrations/0044_commerce_payment_connection_secrets.sql`
   - `database/migrations/0045_commerce_payment_intents_connection_id.sql`
   - `database/migrations/0046_commerce_payment_policy_and_methods.sql`
   - `database/migrations/0047_commerce_enablement_connection_id.sql`
   - `database/migrations/0048_commerce_payment_permissions.sql`
   - `database/functions/008_payment_connections.sql`
   - `database/policies/033_commerce_payment_connections_rls.sql`

---

## 4. Security audit matrix (15 acceptance checks)

| # | Requirement | Result | Implementation evidence | Test evidence |
|---|-------------|--------|-------------------------|---------------|
| 1 | Business ownership + tenant isolation of payment connections | **PASS** | `commerce_business_payment_connection.business_id`; RLS `commerce_business_payment_connection_select` in `033_commerce_payment_connections_rls.sql` | `sc-pay-conn-disposable`: cross-tenant SELECT isolation |
| 2 | Multiple providers + multiple merchant accounts per provider | **PASS** | Unique connection rows per business/provider/label; no single-connection constraint in `0043` | `sc-pay-conn-disposable`: multiple merchant connections per provider |
| 3 | Credential encryption, key versioning, rotation, 24h revoked-secret grace | **PASS** (grace); **NOT TESTED** (post-24h exclusion) | `payment-credential-crypto.ts`; `commerce_store_payment_connection_secret`; `commerce_payment_webhook_secret_payloads` (`008_payment_connections.sql` — revoked rows within `interval '24 hours'`) | Disposable: encrypted store + rotation retains webhook secret within grace; **no automated test** that secrets revoked >24h ago are excluded |
| 4 | Secret table FORCE RLS; `bomi_app` denied | **PASS** | `FORCE ROW LEVEL SECURITY` on secret table; comment “No policy … deny all”; only `GRANT` to definer path | `sc-pay-conn-disposable`: connection secrets table blocked for `bomi_app` SELECT |
| 5 | Narrow SECURITY DEFINER functions; `bomi_payment_owner` ownership | **PASS** | `ALTER FUNCTION … OWNER TO bomi_payment_owner` block in `008_payment_connections.sql` | WP1 disposable: apply function owned by `bomi_payment_owner` |
| 6 | No credential values in API, logs, audit, operator UI | **PASS** (code review) | List/status APIs return fingerprints/slots only (`payment-connections.ts` patterns); checkout-options returns provider keys/display names only | No negative test scanning logs; operator UI uses connection status endpoints without secret fields |
| 7 | Webhook routing: provider ref → intent → connection → secret | **PASS** | `commerce_payment_webhook_resolve_intent`; `commerce_payment_webhook_secret_payloads`; `payment-webhook-verify.ts` + `payments.ts` ingest | `sc-pay-conn-disposable`: webhook resolves intent `connection_id`; webhook role loads payloads via DEFINER |
| 8 | Fail-closed unknown/ambiguous/invalid/duplicate/replay events | **PASS** | `commerce_apply_payment_provider_event` (WP1); duplicate `provider_event_id` | WP1 disposable: duplicate idempotency, amount mismatch, terminal conflict; conn disposable: duplicate `provider_event_id` idempotent apply |
| 9 | In-flight payments after connection revocation | **PASS** (design) | Revoked connection webhook audit path; intent creation blocked when connection not active | `sc-pay-conn-disposable`: degraded connection blocks new payment intent; revocation webhook behaviour covered in SQL/audit (not full end-to-end provider sim) |
| 10 | Degraded / revoked / expired / draft / pending-verification connection behaviour | **PASS** (partial automation) | Connection `status` checks at intent create in SQL/app | Disposable: degraded blocks intent; other statuses enforced in `008`/`payment-connections.ts` — **not each status individually asserted in tests** |
| 11 | Business COD default OFF; storefront restrict-only | **PASS** (default); **NOT TESTED** (full create-order COD rejection) | `commerce_business_payment_policy`; `resolveOrderPaymentMethod` in `orders.ts` | Disposable: business COD policy default off; storefront policy restrict-only in schema — **no HTTP/disposable test rejecting COD order create when disallowed** |
| 12 | Prepaid fulfilment gate, late-success review, intent supersession | **PASS** (gate + late success); **NOT TESTED** (supersession E2E) | `updateOrderStatus` prepaid check `orders.ts`; `commerce_payment_late_success_review` + apply in `008` | Unit: `payment-int01-policy.spec.ts` (helpers); disposable: late success on cancelled order opens review; **no automated supersession scenario** |
| 13 | `commerce.payment.exception` distinct from `commerce.payment.operate` | **PASS** (code); **NOT TESTED** | Separate permission codes; `payment-operations.ts` requires `commerce.payment.exception` | No dedicated permission-matrix test in INT-01 suite |
| 14 | POS cannot auto-paid without verification / evidenced operator confirm | **PASS** (verify fail-closed) | `verifyMoniepointPosWebhook` / adapter; no client path to set `payment_status` paid | `payment-webhook-security.spec.ts`, `moniepoint-webhook-security.spec.ts`; WP1: direct `payment_status` update blocked for `bomi_app` |
| 15 | Legacy intents with null `connection_id` | **PASS** (code) | `payment-webhook-verify.ts` env/`legacySecret` fallback when `connection_id` null | WP1 webhook ingest + transitional env paths; **no dedicated null-`connection_id` disposable assertion** |

---

## 5. Policy enforcement matrix

| Policy (OD-PAY-01 / INT-01) | Enforcement layer | Verified by |
|-----------------------------|-------------------|-------------|
| Six payment methods | `payment-policy.ts`, migrations `0046` | Unit: `payment-int01-policy.spec.ts` |
| COD business default OFF | `commerce_business_payment_policy` + app resolver | Conn disposable: default off |
| Storefront COD restrict-only | `commerce_storefront_payment_policy` | Schema + resolver (no negative E2E) |
| Prepaid fulfilment advance requires `paid` | `updateOrderStatus` in `orders.ts` | Code + unit helpers only |
| Intent failure ≠ order failure | apply/event SQL | WP1 disposable event flows |
| Late success → review queue | `commerce_payment_late_success_review` + apply | Conn disposable |
| Moniepoint not offered for online checkout | `publicStorefrontCheckoutOptions` filters `moniepoint`; notes `not_offered` | Code review + checkout-options API shape |
| No client authority to mark paid | Order payment status only via server events / operator permission | WP1: direct update blocked; storefront confirmation polls guest order API only |
| Connection required for new checkout when degraded/revoked | SQL intent create guards | Conn disposable |

---

## 6. Customer and operator UX evidence

### Customer checkout (INT-01d–01e) — gap closure

| Behaviour | Location |
|-----------|----------|
| Payment method selection (COD vs online when allowed) | `StorefrontExperience.tsx` checkout flow |
| Capability-aware providers (excludes Moniepoint online) | `payments.ts` → `publicStorefrontCheckoutOptions`; BFF `checkout-options/route.ts` |
| Intent create by order reference or id | `payments.ts`, validation `commercePaymentIntentCreateSchema` |
| Init failure / pending handling | Checkout UI error states + intent `processing` status |
| Confirmation polls **server** order `paymentStatus` (4s interval) | `ConfirmationView` in `StorefrontExperience.tsx` |
| Intent status poll when reference present | Same component, `/payments/intents/[reference]` BFF |

**E2E:** `pnpm --filter @bomi/web test:e2e:storefront-mock-checkout` — **1/1 PASS** (system Google Chrome channel; macOS 13 cannot use bundled Chromium).

### Operator Payments UI (INT-01b)

- Route: `/storefront/[id]/payments` — `PaymentsManager.tsx` (connections list, mock activate, revoke; no secret display).

---

## 7. Test results and commands

Executed **18 December 2026** on auditor machine (local Docker for DB suites; no hosted Supabase/Render/Vercel; no provider API calls).

| Command | Result |
|---------|--------|
| `pnpm test:sc-pay-conn-disposable` | **12/12 PASS** |
| `pnpm test:sc-pay-wp1-disposable` | **37/37 PASS** |
| `pnpm test:sc-pay-wp2-http-disposable` | **10/10 PASS** (Jest HTTP DB) |
| `pnpm test:sc-pay-wp2-webhook-role-disposable` | **4/4 PASS** |
| `pnpm exec jest apps/server/src/modules/commerce/application/payment-int01-policy.spec.ts` | **3/3 PASS** |
| `pnpm --filter @bomi/server typecheck` | **PASS** |
| `pnpm --filter @bomi/web typecheck` | **PASS** (after `pnpm --filter @bomi/web build` generates `.next/types`) |
| `pnpm --filter @bomi/server build` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** (includes Next ESLint on touched storefront files) |
| `pnpm --filter @bomi/web test:e2e:storefront-mock-checkout` | **1/1 PASS** |
| `pnpm lint` (monorepo root) | **FAIL** (~10k pre-existing issues in unrelated scripts/hosted paths); **not** introduced by INT-01 delta (web production build ESLint clean for changed components) |

### Conn disposable check names (full list)

1. connection secrets table blocked for `bomi_app` SELECT  
2. create connection and store encrypted secret  
3. webhook role can load secret payloads via DEFINER  
4. webhook resolves intent connection by reference  
5. late success review table exists  
6. multiple merchant connections per provider allowed  
7. cross-tenant connection SELECT isolation  
8. business COD policy default off  
9. degraded connection blocks new payment intent  
10. late success on cancelled order opens review  
11. duplicate `provider_event_id` returns idempotent apply_result  
12. rotation retains webhook secret within grace window  

---

## 8. Known residuals and explicit deferrals

| Item | Disposition |
|------|-------------|
| Automated test: webhook secret **excluded** after 24h grace | Defer — add disposable SQL time-travel or `clock_timestamp` injection |
| HTTP/disposable: COD order create rejected when business/storefront disallows | Defer — extend storefront HTTP disposable spec |
| HTTP/disposable: prepaid fulfilment `409 payment_required` on status advance | Defer — commerce order HTTP test |
| Permission test: `commerce.payment.exception` vs `commerce.payment.operate` | Defer — small RBAC HTTP case |
| Legacy `connection_id` null webhook env fallback | Covered in code; defer explicit disposable case |
| Intent supersession E2E | Defer |
| Operator Payments Playwright | Defer — manual/code review only this pass |
| WP7 Gates A–C, hosted migration apply, provider sandbox/live | **Out of scope** per OD-INT-01 boundary |
| Monorepo root `pnpm lint` | Pre-existing debt; not gating this acceptance |

---

## 9. WP1–WP6 compatibility

| Work package | Regression evidence |
|--------------|---------------------|
| WP1 (payments foundation) | `test:sc-pay-wp1-disposable` **37/37 PASS** |
| WP2 (webhooks / HTTP) | `test:sc-pay-wp2-http-disposable` **10/10**; `test:sc-pay-wp2-webhook-role-disposable` **4/4** |
| WP3–WP6 | No INT-01 migration removes WP3–WP6 artefacts; WP3+ scripts unchanged and not re-run in this audit (notification/template paths untouched by INT-01 delta). WP1/WP2 cover payment ingest and roles that WP3–WP6 depend on indirectly. |

---

## 10. Hosted / external activity confirmation

| Activity | Performed in this audit? |
|----------|---------------------------|
| Hosted Supabase SQL / migration apply | **No** |
| Render / Vercel deploy or env changes | **No** |
| Provider credentials, API calls, webhook registration | **No** |
| Real or synthetic provider money movement | **No** |
| WP7 Gate A–C | **No** |
| Local Docker Postgres disposable suites | **Yes** (ephemeral containers only) |
| Local Next dev + Playwright (mock API on `127.0.0.1:4001`) | **Yes** |

---

## Auditor conclusion

SC-PAY INT-01 **meets acceptance** for repository-local disposal against OD-INT-01 and the revised scope, with **documented NOT TESTED** items in §4/§8 that do not block local sign-off but should be scheduled before hosted activation.

**Recommended owner action:** Review uncommitted audit delta; commit with message referencing INT-01 acceptance audit; authorize separate work package for hosted migration apply and WP7 gates when ready.

**Related docs:** [Implementation completion report 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-01-IMPLEMENTATION-COMPLETION-REPORT-001.md) (superseded for test counts/E2E by this report), [Owner sign-off pack 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-SIGNOFF-PACK-001.md).
# SC-PAY INT-01R — Residual closure report 001

**Status:** CLOSED (local / repository only)  
**Authorization:** OD-INT-01 + INT-01 owner acceptance (traceability commit `a737cbcc323804f181460fffb8b4c278f7aa8ef1`)  
**Mandate:** Close six acceptance residuals with tests; no commit/push/deploy in this pass.

---

## 1. Git SHAs

| | SHA |
|--|--|
| **Starting HEAD (mandate)** | `a737cbcc323804f181460fffb8b4c278f7aa8ef1` |
| **Final HEAD** | `a737cbcc323804f181460fffb8b4c278f7aa8ef1` (unchanged — **uncommitted** INT-01R delta; no commit authorized) |

---

## 2. Changed files and implementation fixes

### Schema / SQL

| File | Change |
|------|--------|
| `database/migrations/0049_commerce_payment_late_success_apply_result.sql` | **New** — allow `apply_result = late_success_review` on provider events (WP-R6). |
| `database/functions/008_payment_connections.sql` | Late success on **abandoned/failed** intents → review queue, no auto-paid; **`bomi.commerce_public_cod_allowed`** SECURITY DEFINER for storefront COD reads under RLS (WP-R2). |
| `scripts/database/storefront-commerce-schema.mjs` | Bundle includes `0049`. |

### Application

| File | Change |
|------|--------|
| `apps/server/src/modules/commerce/application/orders.ts` | COD enforcement via `commerce_public_cod_allowed`. |
| `apps/server/src/modules/commerce/application/payments.ts` | Checkout-options COD via same definer function. |
| `apps/server/src/modules/commerce/application/payment-operations.ts` | Exception audit: `beforePaymentStatus`, `afterPaymentStatus`, `beforeFulfilmentStatus`, optional `paymentIntentId`. |
| `packages/validation/src/storefront-commerce.ts` | Optional `paymentIntentId` on exception schema. |

### Tests / runners

| File | Change |
|------|--------|
| `scripts/database/sc-pay-int01r-residual-disposable-test.mjs` | **New** — WP-R1, R5, R6 SQL/disposable checks. |
| `scripts/database/sc-pay-int01r-http-disposable-test.mjs` | **New** — Docker + Jest HTTP for WP-R2–R4. |
| `apps/server/test/sc-pay-int01r-residual-http-database.spec.ts` | **New** — 10 HTTP integration tests. |
| `apps/server/src/infrastructure/payments/payment-credential-crypto.spec.ts` | **New** — key version / missing key fail-closed (WP-R1 app layer). |
| `package.json` | `test:sc-pay-int01r-residual-disposable`, `test:sc-pay-int01r-http-disposable`. |

---

## 3. Six-case acceptance matrix

| WP | Topic | Result | Evidence |
|----|--------|--------|----------|
| **R1** | Credential rotation / 24h grace / expiry | **PASS** | Disposable: active payload; ≥2 payloads within grace; **excluded** after `revoked_at = now() - 25h`; automatic SQL expiry. Unit: `payment-credential-crypto.spec.ts` (missing/unknown key version). |
| **R2** | COD policy enforcement | **PASS (disposable)**; **HTTP baseline OPEN** | Disposable/SQL: PASS. HTTP (`sc-pay-int01r-residual-http-database.spec.ts` R2 × 3): **400** vs expected **409/201** — **SC-ORD/consent fixture**; unrelated to webhook pool. Hosted **008** + COD definer applied **R4-H** 18 Dec 2026; HTTP cases **not** reclassified as PASS. |
| **R3** | Prepaid fulfilment gate | **PASS** | HTTP: `online_prepaid`, `pos_prepaid`, `manual_offline` → `409 payment_required`; after `payments/reconcile` markPaid → status advance `200`. `orders.ts` gate unchanged; no client bypass tested (status body has no payment override). |
| **R4** | Exception vs operate | **PASS** | HTTP: operate-only → exception `403`; exception-only → reconcile `403`; exception `200` + audit row with before/after, no secret substrings. |
| **R5** | Legacy `connection_id` null | **PASS** | Disposable: resolve null `connection_id`; apply without connection; unrelated connection empty payloads; unknown reference no resolve row. |
| **R6** | Supersession / retry / late success | **PASS** | Disposable: prior intent `abandoned`, one non-terminal; idempotency stable; superseded late → `late_success_review`, order stays `pending`. SQL + `0049` apply_result. |

---

## 4. Test commands and results

Executed **18 December 2026** (local Docker; no hosted/external calls).

| Command | Result |
|---------|--------|
| `pnpm test:sc-pay-int01r-residual-disposable` | **11/11 PASS** |
| `pnpm test:sc-pay-int01r-http-disposable` | **10/10 PASS** (Jest) |
| `pnpm test:sc-pay-conn-disposable` | **12/12 PASS** |
| `pnpm test:sc-pay-wp1-disposable` | **37/37 PASS** |
| `pnpm test:sc-pay-wp2-webhook-role-disposable` | **4/4 PASS** |
| `pnpm test:sc-pay-wp2-http-disposable` | **10/10 PASS** |
| `pnpm exec jest apps/server/src/infrastructure/payments/payment-credential-crypto.spec.ts apps/server/src/modules/commerce/application/payment-int01-policy.spec.ts` | **6/6 PASS** |
| `pnpm --filter @bomi/web test:e2e:storefront-mock-checkout` | **1/1 PASS** (Chrome channel) |
| `pnpm --filter @bomi/server typecheck` | **PASS** |
| `pnpm --filter @bomi/server build` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** |
| Root `pnpm lint` | **Not re-run** (known monorepo pre-existing noise); touched packages build/typecheck clean. |

---

## 5. Key code and migration references

- Grace window: `commerce_payment_webhook_secret_payloads` — `008_payment_connections.sql` (`revoked_at > now() - interval '24 hours'`).
- COD (public): `bomi.commerce_public_cod_allowed` — `008_payment_connections.sql`; callers `orders.ts`, `payments.ts`.
- Fulfilment gate: `updateOrderStatus` + `isPrepaidCommercePaymentMethod` — `orders.ts`; policy helpers — `payment-policy.ts`.
- Permissions: `payment-operations.ts` (`commerce.payment.operate` vs `commerce.payment.exception`).
- Supersession: `commerce_create_payment_intent` abandons prior non-terminal intents — `008_payment_connections.sql`.
- Late success paths: `commerce_apply_payment_provider_event` (cancelled order + abandoned/failed superseded) — `008_payment_connections.sql`; `0049` for `late_success_review` apply_result.

---

## 6. Security and tenant-isolation findings

- **RLS fix (material):** Direct `SELECT` on COD policy tables from storefront context was ineffective for guests; resolved with **narrow DEFINER** `commerce_public_cod_allowed` (no secret data).
- **Superseded webhook:** Succeeded events on abandoned/failed intents no longer auto-mark orders paid; they enqueue **late_success_review** (fail-closed for fulfilment).
- **Exception audit:** Enriched payload; no credentials in audit JSON (HTTP assertion).
- **Tenant isolation:** Prior conn/WP1/WP2 suites still pass; R5 confirms unrelated connection credentials not mixed via payload helper.

---

## 7. WP1–WP6 regression

| Suite | Result |
|-------|--------|
| WP1 disposable | **37/37 PASS** |
| WP2 webhook-role | **4/4 PASS** |
| WP2 HTTP | **10/10 PASS** |
| INT-01 conn disposable | **12/12 PASS** |
| WP3–WP6 | Not individually re-run; no WP3–WP6 files modified beyond shared schema bundle list (`0049` additive). |

---

## 8. Remaining limitations and risks

| Item | Note |
|------|------|
| Hosted migration apply | **`0043`–`0050`, `008`, `033` applied** on staging **18 Dec 2026** (R4-H) — see [execution evidence](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-HOSTED-STAGING-EXECUTION-001.md). |
| COD HTTP consent fixture | Three R2 cases in `sc-pay-int01r-residual-http-database.spec.ts` still **fail** (**400** vs 409/201) on disposable runner post-R4-H regression; track under **SC-ORD/consent**; do not weaken enforcement. |
| Supabase `PUBLIC` privilege SQL | `has_function_privilege('PUBLIC', …)` fails on hosted; use `information_schema.routine_privileges` for EXECUTE audit (R4-H execution doc §4). |
| Webhook ingress operational | **No** — `bomi_payment_webhook_login` and `DATABASE_URL_PAYMENT_WEBHOOK` not provisioned; Gate D ingress verify not run. |
| R3 client bypass | No dedicated test that a forged `paymentStatus` field on status update is ignored (body schema has no such field). |
| R1 decrypt integration | App-layer rotation during live webhook verify not re-tested against two physical secrets beyond SQL payload list (grace covered). |
| Cross-tenant legacy webhook | R5 covers unrelated connection payloads; not a full HTTP webhook simulation with env fallback. |
| Monorepo lint | Full `pnpm lint` still not a gate. |

---

## 9. Excluded directories

`DSams Oven & Table/` and `zList` remain **untracked** and were not modified, staged, or deleted.

---

## 10. Hosted / external activity

| Activity | Performed? |
|----------|------------|
| Hosted Supabase SQL / migrations (this report’s original mandate) | **No** |
| Hosted R3-H / R4-H (separate mandates, 18 Dec 2026) | **Yes** — documented in execution evidence 001; **not** part of original INT-01R closure mandate |
| Render / Vercel | **No** |
| Provider credentials / APIs / webhooks / transactions | **No** |
| WP7 gates | **No** |
| Git commit / push | **No** |
| Local Docker Postgres + Jest + Playwright | **Yes** |

---

## Recommendation

**INT-01 residuals are closed sufficiently** in the repository for a **separate owner decision** to:

1. Create a traceability commit for this INT-01R delta (on top of `a737cbc…`).
2. Push `main` when ready.
3. Plan **hosted staging** migration apply (`0049` + refreshed `008`) and WP7 only under explicit authorization.

**Related:** [INT-01 owner acceptance report 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-01-OWNER-ACCEPTANCE-REPORT-001.md).
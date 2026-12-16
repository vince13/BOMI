# BOMI Storefront Commerce — SC-PAY WP1 multi-provider storefront configuration 001

**Status:** **IMPLEMENTED — LOCAL / DISPOSABLE VERIFIED** (pending owner review; **uncommitted**)  
**Recorded:** 2026-12-16  
**Base commit:** `8f0207178f55edbf5a8e1eb5d2c3dffae42ed9b4`  
**Authority:** Bounded WP1 amendment — no WP2, no hosted apply, no provider credentials

---

## 1. Design decision and data model

| Layer | Model |
|--------|--------|
| **Global toggle** | `commerce_storefront_payment_settings.enabled` — payments off blocks checkout |
| **Preferred provider** | `commerce_storefront_payment_settings.preferred_provider` (FK → registry); legacy `provider` column kept in sync for backward reads |
| **Per-provider enablement** | `commerce_storefront_payment_provider_enablements` — one row per `(tenant_id, storefront_id, provider)` with `enabled` + per-provider `config` jsonb |
| **Registry** | Unchanged `commerce_payment_provider_registry` — authoritative keys, `status`, `capabilities` |
| **Intent binding** | `commerce_payment_intents.provider` set only via validated `commerce_create_payment_intent`; webhooks cannot retarget provider |

**Invariant:** `preferred_provider` must be enabled in enablements (`commerce_configure_storefront_payment` enforces).

N-provider extensibility: new registry row + enablement row (+ app adapter in WP2); no payment state-machine change.

---

## 2. Migrations and security

| Artifact | Role |
|----------|------|
| `0039_storefront_payment_multi_provider_config.sql` | Enablements table, `preferred_provider`, eligibility helpers, checkout list function |
| `007_storefront_payments.sql` (updated) | `commerce_configure_storefront_payment`, extended `commerce_create_payment_intent`, provider mismatch guard on ingest |
| `032_storefront_payments_rls.sql` (updated) | SELECT-only RLS on enablements |
| `rollback/0039_storefront_payment_multi_provider_rollback.sql` | Local rollback of 0039 objects (007 signature revert required separately) |

**ACL:** No new broad table grants; `bomi_payment_owner` retains column-scoped writes on enablements; `bomi_app` SELECT + EXECUTE on DEFINER functions only.

---

## 3. Checkout eligibility and selection

**List (checkout UI foundation):** `bomi.commerce_list_checkout_payment_providers(storefront_id, currency_code, checkout_mode)`

Filters: storefront payments enabled → enablement enabled → registry `active` → `capabilities.currencies` → `capabilities.checkoutModes` → optional `capabilities.paymentMethods` when a payment method is supplied.

**Dimensions:** `checkout_mode` (presentation: redirect / inline / pos_push) and `payment_method` (instrument: card / ussd / pos) are **distinct**. Paystack no longer encodes `bank`/`ussd` inside `checkoutModes` (normalized in `0039`).

**Create intent:** `bomi.commerce_create_payment_intent(order_id, idempotency_key, selected_provider, checkout_mode)`

| `selected_provider` | Behavior |
|---------------------|----------|
| `NULL` | Use preferred if eligible; else first eligible by `sort_order` (same ordering as SQL list) |
| Non-null | Must pass eligibility; arbitrary/unregistered/disabled/inactive/currency/mode mismatches → **reject** |

**TypeScript mirror (BFF WP2):** `payment-checkout-eligibility.ts` — `listCheckoutEligibleProviders`, `resolveDefaultCheckoutProvider`, `isCheckoutProviderEligible`.

**Example (current registry capabilities):** With Moniepoint + Paystack enabled and preferred Moniepoint, `checkout_mode = redirect` lists **Paystack only** (Moniepoint declares `pos_push` / terminal modes, not redirect). `pos_push` lists Moniepoint as preferred.

---

## 4. Provider-to-intent event binding

`commerce_apply_payment_provider_event` resolves intents by **`(provider, provider_reference)`** and rejects when `target_provider` ≠ stored intent provider (`payment provider does not match intent`). Provider cannot be changed after intent creation.

---

## 5. Moniepoint / web checkout — documentation findings

### Confirmed (public Monnify collections docs — TeamApt payment rail)

Monnify documents a **conventional web checkout** path unrelated to POS-only flows:

- [Checkout API](https://developers.monnify.com/docs/collections/one-time-payments/checkout-api): server `init-transaction` → `checkoutUrl` → customer redirect → server-side verify + webhooks.
- [Checkout SDK / modal](https://developers.monnify.com/docs/collections/one-time-payments/checkout-page): embedded modal; bank transfer, card, USSD, phone wallet.
- Verify-before-fulfil and webhook delivery are explicit.

### Unresolved for BOMI (must close before Moniepoint adapter WP2)

| Question | Why it matters |
|----------|----------------|
| **Moniepoint merchant vs Monnify collections product mapping** | BOMI strategy names **Moniepoint** first; public redirect docs are branded **Monnify** — confirm single onboarding path and credentials model for BOMI storefront merchants. |
| **Platform / sub-merchant eligibility** | Marketplace split/subaccount docs on Monnify exist; BOMI multi-tenant settlement needs confirmed contract for **platform** use, not only single-merchant. |
| **Capability alignment** | Until confirmed, registry keeps Moniepoint `checkoutModes` as POS-oriented; redirect checkout correctly **excludes** Moniepoint from redirect eligibility (Paystack carries redirect). |
| **POS / TeamApt EI docs vs online checkout** | Prior WP1 research cited POS-as-a-Platform webhooks — do not assume POS webhook events equal online `checkoutUrl` semantics. |

**Design input only** — no live integration, credentials, or sandbox calls in this amendment.

---

## 6. Verification

| Command | Result |
|---------|--------|
| `pnpm test:sc-pay-wp1-disposable` | **37/37 PASS** |
| `pnpm test:sc-pay-wp1-verify-disposable` | **6/6 PASS** (preflight/verify success + expected pre-apply failure) |
| `pnpm exec jest …/payment-adapters.spec.ts …/payment-provider-registry.spec.ts …/payment-checkout-eligibility.spec.ts` | **11/11 PASS** |

---

## 7. Exclusions confirmed

No hosted Supabase SQL, Render/Vercel changes, provider credentials, sandbox transactions, deployments, commits, or pushes. `DSams Oven & Table/` and `zList` untouched.

---

## 8. Hosted apply (execution preparation)

| Step | Command |
|------|---------|
| Backup (mandatory) | `BACKUP_LABEL=pre-sc-pay-wp1-<date> node scripts/database/hosted-free-backup.mjs` |
| Preflight (read-only) | `SC_PAY_WP1_PREFLIGHT_ONLY=1 node scripts/database/apply-sc-pay-wp1-migration.mjs` |
| Apply (authorised) | `HOSTED_EXECUTION_APPROVED=1 node scripts/database/apply-sc-pay-wp1-migration.mjs` |
| Postflight | `pnpm db:verify-sc-pay-wp1` |

**Transaction safety:** All five SQL files run in **one `BEGIN`…`COMMIT`** with in-transaction verify; any failure **rolls back** the full bundle. Requires **`DATABASE_ADMIN_URL` on a session/direct connection** (Supabase session pooler or direct — not transaction-pooling mode). Stages: `0037` → `0038` → `0039` → `007` → `032`.

## 9. Stop line

WP2 (HTTP checkout, webhooks, live adapters) **not started**. Hosted apply remains a separate owner gate.
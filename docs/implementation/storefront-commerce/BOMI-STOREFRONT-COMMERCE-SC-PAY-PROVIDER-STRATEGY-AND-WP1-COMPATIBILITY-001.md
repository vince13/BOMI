# SC-PAY — Provider strategy amendment and WP1 compatibility review

**Recorded:** 2026-12-16  
**Owner policy:** **Moniepoint first**, **Paystack second**, **N providers** via adapters (not a fixed pair).  
**WP1 compatibility:** **Compatible with bounded amendments** (implemented in commit following review).  
**WP2 / live integrations:** Not authorised.

---

## 1. WP1 compatibility decision

### Finding: **Compatible with bounded amendments**

Before amendment, WP1 used `CHECK (provider IN ('mock','paystack','flutterwave'))` on settings, intents, and events, and TypeScript `commercePaymentProviders` was a fixed three-value union. That **did not** meet the Moniepoint-first, N-provider registry requirement.

**Amendments applied (no state-machine redesign):**

| Change | Purpose |
|--------|---------|
| `0038_storefront_payment_provider_registry.sql` | Canonical **provider_key** catalog + `capabilities` jsonb; FK from payment tables |
| `bomi.commerce_payment_provider_is_active()` | Server rejects inactive/unknown keys at intent create and event ingest |
| `payment-provider-registry.ts` | Application registry/resolver; register adapters without touching SQL state machine |
| Contracts | `CommercePaymentProviderKey` (open string + known keys list) |
| Disposable tests | Moniepoint-configured intent + inactive `flutterwave` rejection |

**Unchanged (still compatible):**

- Intent lifecycle and `payment_intent_transition_allowed`
- Idempotent `(provider, provider_event_id)` and `(provider, provider_reference)`
- Order `payment_status` guard trigger
- Tenant RLS on payment facts; provider catalog readable by active members
- No `finance_payments` usage

---

## 2. Required architecture (implemented / documented)

| Requirement | WP1 implementation |
|-------------|-------------------|
| Stable provider key, not hardcoded enum | `commerce_payment_provider_registry.provider_key` + FK |
| Common adapter contract | `PaymentProviderAdapter` + `PaymentProviderRegistry` |
| Moniepoint first registered adapter | Registry sort_order `10`; `createDefaultPaymentProviderRegistry()` registers Moniepoint before Paystack |
| Paystack second | sort_order `20` |
| Additional adapters without core redesign | `registry.register({ key: "future_provider", ... })` + DB `INSERT` into registry |
| Server-side provider selection | `commerce_storefront_payment_settings.provider` only; create intent copies from settings |
| Browser cannot override provider | No public API in WP1; ingest resolves intent by `provider_reference` under stored `provider` |
| Isolated credentials / webhook config | WP2: env per provider (`MONIEPOINT_*`, `PAYSTACK_*`); capabilities declare signature type |
| Preserve provider references & event ids | Columns unchanged; uniqueness per provider namespace |
| Normalize to canonical events | `NormalizedProviderPaymentEvent` + SQL `normalized_status` / `event_type` |
| Explicit capabilities | `capabilities` jsonb in registry + TS `PaymentProviderCapabilities` |

---

## 3. Moniepoint — research summary (official / primary sources)

Sources: [Moniepoint POS Apps — Getting Started](https://teamapt.atlassian.net/wiki/spaces/EI/pages/2170421476/Getting+Started), [POS as a Platform / Webhooks](https://teamapt.atlassian.net/wiki/spaces/EI/pages/1892974728/POS+as+a+Platform+Documentation), integration walkthroughs referencing **Purchase, Transfers, Card Transfers, POS Transfers** event types and **subscription webhook secrets**.

| Capability | Assessment |
|------------|------------|
| Payment initialization / checkout | **POS / terminal push** and ERP-style flows are documented; **standard hosted card checkout like Paystack** is not evidenced in the same API surface. BOMI WP2 must choose: terminal-push for in-person, or confirm Moniepoint online product if required for pure web checkout. |
| Methods / currency | **NGN**; card and transfer notifications via terminal/webhook event types (integration-dependent). |
| Transaction verification | API explorer + webhook event logs / resend documented on developer portal. |
| Webhooks | Subscription-based URLs, **per-subscription secret**, selectable event types, delivery logs. |
| Idempotency / references | Treat provider event id + transaction reference as **opaque**; map in adapter; enforce BOMI idempotency via `commerce_payment_provider_events`. |
| Refunds / reversals | **Not confirmed** for POS webhook path in reviewed docs — **adapter_gated**; manual operator flow until verified. |
| Settlement / reconciliation | Merchant settlement via Moniepoint account; platform split/marketplace **not verified** for POS platform — capabilities flag `unverified_pos_platform`. |
| Onboarding | Business dashboard API keys, scoped permissions, ERP integration toggle, webhook setup. |

**Safe adapter stance:** Moniepoint adapter normalizes **webhook notifications** into canonical statuses; does not assume Paystack-equivalent `initialize → redirect URL` until product/API is confirmed for BOMI’s web storefront.

---

## 4. Paystack — second provider comparison

Sources: [Split payments](https://paystack.com/docs/payments/split-payments/), [Webhooks](https://paystack.com/docs/payments/webhooks/), [Transaction API](https://paystack.com/docs/api/transaction/).

| Capability | Paystack |
|------------|----------|
| Online checkout | **Strong** — `transaction/initialize`, popup, bank, USSD |
| Currency | **NGN** (kobo) |
| Webhooks | `charge.success`; **HMAC SHA512** `Paystack-Signature` with `t` + `v1` |
| Idempotency | Transaction `reference` + event delivery retries |
| Refunds | API supported (defer WP2 implementation) |
| Split / marketplace | **Subaccounts**, `split_code`, dynamic `split` object |

---

## 5. Gaps and WP2 decisions (unchanged)

- OD-PAY-01 … OD-PAY-06 from engineering assessment remain open.
- **New:** Confirm Moniepoint **web vs POS** integration path for BOMI public storefront (Moniepoint-first may imply terminal push or hybrid, not only redirect checkout).

---

## 6. Verification (post-amendment)

| Command | Result |
|---------|--------|
| `pnpm test:sc-pay-wp1-disposable` | **25/25 PASS** |
| `pnpm exec jest … payment-adapters.spec.ts payment-provider-registry.spec.ts` | **6/6 PASS** |

---

## 7. Files touched (amendment)

- `database/migrations/0038_storefront_payment_provider_registry.sql` (new)
- `database/functions/007_storefront_payments.sql` (active provider validation)
- `database/policies/032_storefront_payments_rls.sql` (registry RLS)
- `scripts/database/storefront-commerce-schema.mjs`
- `scripts/database/sc-pay-wp1-disposable-test.mjs`
- `scripts/database/apply-sc-pay-wp1-migration.mjs`
- `packages/contracts/src/storefront-commerce.ts`
- `apps/server/.../payment-provider-registry.ts` (+ spec)
- `apps/server/.../payment-adapters.ts`
- `docs/.../BOMI-STOREFRONT-COMMERCE-SC-PAY-WP1-IMPLEMENTATION-001.md` (pending cross-link)

---

## 8. Stop line

WP1 foundation is **ready for owner acceptance** under the amended provider strategy. **No WP2**, hosted migration, credentials, or live provider calls under this review.
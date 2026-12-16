# BOMI Storefront Commerce — SC-PAY WP1 implementation 001

**Status:** **IMPLEMENTED — LOCAL / DISPOSABLE VERIFIED** (WP1 + provider-registry + multi-provider config amendment — multi-provider doc pending owner review, uncommitted)  
**Recorded:** 2026-12-16  
**Authority:** Owner authorization SC-PAY-WP1 — no hosted apply, no provider credentials, no WP2+

---

## 1. Delivered scope

| Item | Location |
|------|----------|
| Additive migration `0037` | `database/migrations/0037_storefront_payments_foundation.sql` |
| Provider registry `0038` | `database/migrations/0038_storefront_payment_provider_registry.sql` |
| Multi-provider config `0039` | `database/migrations/0039_storefront_payment_multi_provider_config.sql` |
| SECURITY DEFINER functions | `database/functions/007_storefront_payments.sql` |
| RLS policies | `database/policies/032_storefront_payments_rls.sql` |
| Schema registry | `scripts/database/storefront-commerce-schema.mjs` |
| Mock provider contract + registry (TS) | `payment-types.ts`, `payment-adapters.ts`, `payment-provider-registry.ts` |
| Contracts permissions | `packages/contracts/src/storefront-commerce.ts` |
| Disposable matrix | `scripts/database/sc-pay-wp1-disposable-test.mjs` |
| Hosted apply/verify gate (not run) | `scripts/database/apply-sc-pay-wp1-migration.mjs`, `scripts/database/sc-pay-wp1-verify.mjs` |

**Not delivered (WP2+):** HTTP controllers, storefront checkout UI, Paystack/Flutterwave adapters, webhooks route, operator PWA screens.

---

## 2. Schema

### Tables

- **`commerce_storefront_payment_settings`** — per-storefront `enabled`, `preferred_provider` (+ legacy `provider` synced), `config` jsonb.
- **`commerce_storefront_payment_provider_enablements`** — per-storefront per-provider `enabled` + `config`.
- **`commerce_payment_intents`** — binds `order_id`; **amount_minor** and **currency_code** copied from order at creation; `provider_reference` unique per provider; optional `idempotency_key` per storefront.
- **`commerce_payment_provider_events`** — append-only log; **unique (`provider`, `provider_event_id`)** for webhook idempotency.

### Order guard

Trigger **`commerce_orders_payment_status_guard`** — rejects `payment_status` updates unless session `bomi.payment_status_mutation = authorized` (set only inside `commerce_apply_payment_provider_event`).

### Permissions (seeded)

- `commerce.payment.read`
- `commerce.payment.configure`
- `commerce.payment.operate`

### Roles

- **`bomi_payment_owner`** — owns DEFINER functions; column-scoped table grants.
- **`bomi_payment_webhook`** — `EXECUTE` on ingest function only (WP3 login optional).

---

## 3. State machine

### Intent statuses

`created` → `requires_action` \| `processing` \| `failed` \| `abandoned`  
`requires_action` → `processing` \| `failed` \| `abandoned`  
`processing` → `succeeded` \| `failed`  
`succeeded` → `refund_pending`  
`refund_pending` → `refunded_partial` \| `refunded_full`  

Enforced in SQL: `bomi.payment_intent_transition_allowed` and `bomi.commerce_apply_payment_provider_event`.

### Order `payment_status`

- **`paid`** — only when intent reaches `succeeded` and amounts/currency still match the order row.
- **`failed`** — only from `failed` event while order still `not_required` or `pending`.
- No client or operator direct UPDATE (trigger).

---

## 4. Functions

| Function | Caller | Purpose |
|----------|--------|---------|
| `bomi.commerce_configure_storefront_payment(storefront, enabled, preferred, enablements_json)` | `bomi_app` + operator + `commerce.payment.configure` | Upsert settings + enablements; audit `commerce.payment_settings_configured` |
| `bomi.commerce_list_checkout_payment_providers(storefront, currency, checkout_mode)` | `bomi_app` + tenant/storefront context | Eligible checkout choices |
| `bomi.commerce_create_payment_intent(order_id, idempotency_key, selected_provider, checkout_mode)` | `bomi_app` + tenant/storefront context | Create intent; validate provider; amount from order; audit `commerce.payment_intent_created` |
| `bomi.commerce_apply_payment_provider_event(...)` | `bomi_app`, `bomi_payment_webhook` | Idempotent ingest; transition intent; authorized order `payment_status`; audit on success |
| `bomi.payment_operator_assert` | internal | Permission check for configure path |

---

## 5. RLS

- `bomi_app`: **SELECT only** on payment tables; policies require `commerce.payment.read` at storefront scope.
- Mutations only through DEFINER functions (same pattern as SC-NOT).
- No policies for `anon` / `service_role` / webhook role on tables.

---

## 6. Verification

| Command | Result (2026-12-16) |
|---------|---------------------|
| `pnpm test:sc-pay-wp1-disposable` | **25/25 PASS** (post Moniepoint-first registry amendment) |
| `pnpm exec jest --runInBand apps/server/src/modules/commerce/application/payment-adapters.spec.ts` | **3/3 PASS** |

Disposable matrix covers: upgrade path 0036→0037, idempotent migration rerun, intent amount/currency integrity, idempotency key, payment_status guard, processing→succeeded path, audit rows, duplicate provider events, wrong amount, terminal conflict after succeeded, tenant isolation, function ownership, webhook role execute privilege.

---

## 7. WP1 acceptance criteria

- [x] Additive schema separate from `finance_payments`
- [x] Server-controlled payment and order payment status
- [x] Idempotent provider events and duplicate handling
- [x] Tenant-scoped RLS and least-privilege owner grants
- [x] Mock adapter contract in TypeScript
- [x] Disposable adversarial matrix green
- [x] No hosted SQL / no provider credentials

---

## 8. WP2 open decisions (unchanged)

See `BOMI-STOREFRONT-COMMERCE-SC-PAY-ENGINEERING-ASSESSMENT-001.md` — OD-PAY-01 through OD-PAY-06 (auto-confirm, stock hold, SC-NOT timing, provider choice, finance ledger link, refunds).
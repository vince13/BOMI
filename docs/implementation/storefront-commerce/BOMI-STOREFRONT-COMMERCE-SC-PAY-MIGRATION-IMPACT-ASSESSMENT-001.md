# Migration impact and security assessment 001

**Revision:** 1.1 — schema closure (proposed DDL summary; **not authored** in repo migrations)

## Migration inventory

| ID | Objects | Backward compat |
|----|---------|-----------------|
| **0043** | `commerce_business_payment_connection`, `commerce_business_payment_connection_event` | Additive |
| **0044** | `commerce_business_payment_connection_secret` | Additive |
| **0045** | `commerce_payment_intents.connection_id` FK nullable | Old intents null OK |
| **0046** | `commerce_orders.payment_method`, `payment_policy_version`; `commerce_business_payment_policy`; `commerce_storefront_payment_policy` | Backfill `payment_method = not_required` |
| **0046b** | `commerce_payment_late_success_review` | Additive |
| **0047** | `enablements.connection_id` FK nullable | Dual-read period |
| **0048** | Permissions `commerce.payment.connect`, `commerce.payment.exception`; seed | Additive |
| **0049** | RLS policies file for connection tables | Additive |

## 0043 — `commerce_business_payment_connection`

Columns (proposed):

- `id uuid PK`, `tenant_id`, `business_id` (FK composite tenant)
- `provider text FK → commerce_payment_provider_registry`
- `display_name text`, `environment text CHECK (test|live)`
- `status text CHECK (draft|pending_verification|active|degraded|revoked|expired)`
- `merchant_id text`, `merchant_metadata jsonb` (terminal ids, Paystack business id)
- `verified_at timestamptz`, `created_at`, `updated_at`

Indexes:

- `(tenant_id, business_id, provider, status)`
- `(tenant_id, business_id, created_at DESC)`

RLS: FORCE; SELECT for operators with business scope; INSERT/UPDATE via DEFINER only.

Ownership: tables owned by `bomi_payment_owner`; functions SECURITY DEFINER.

## 0044 — `commerce_business_payment_connection_secret`

Columns:

- `id uuid PK`, `connection_id FK`, `key_version int`, `ciphertext bytea`, `slot text`, `active boolean`, `created_at`

Indexes:

- `UNIQUE (connection_id, slot, key_version)`
- Partial `UNIQUE (connection_id, slot) WHERE active`

RLS: **deny all** to `bomi_app`; no SELECT policy.

## 0045 — intents

- `connection_id uuid REFERENCES commerce_business_payment_connection(id)` **NULL allowed**
- Index `(provider, provider_reference)` — exists via intent uniqueness; confirm composite with provider column
- Partial unique: **one non-terminal intent per order** — proposed `UNIQUE (order_id) WHERE status NOT IN (terminal statuses)` or enforced in DEFINER

## 0046 — orders and policy

- `commerce_orders.payment_method text NOT NULL DEFAULT 'not_required' CHECK (...)` 
- `commerce_business_payment_policy (tenant_id, business_id PK, cod_allowed boolean DEFAULT false)`
- `commerce_storefront_payment_policy (tenant_id, storefront_id PK, cod_restricted boolean DEFAULT false)`

Constraint: storefront COD only if business `cod_allowed`.

## 0046b — late success review

- `id`, `tenant_id`, `order_id`, `intent_id`, `provider_event_id`, `status` (open|resolved|refunded_manually), `created_at`, `resolved_at`, `resolver_id`

## 0047 — enablements

- `connection_id uuid NULL FK` — required for new enablements when feature flag on

## 0048 — permissions and functions

Seed `commerce.payment.connect`, `commerce.payment.exception`.

Functions (proposed names):

- `bomi.commerce_create_payment_connection(...)`
- `bomi.commerce_revoke_payment_connection(...)`
- `bomi.payment_connection_assert(business_id, permission)`
- `bomi.payment_connection_decrypt_for_webhook(connection_id)` — internal

Extend `commerce_create_payment_intent` to set `connection_id`, enforce single non-terminal, set order `pending` when prepaid* methods.

**Preserve:** `commerce_apply_payment_provider_event` semantics; extend only for late-success review side effect when order `cancelled`.

## Cutover

1. Deploy migrations nullable.
2. Deploy app dual-read env + connection.
3. INT-01 mock connections on staging.
4. WP7 synthetic connection row optional.
5. New intents require `connection_id`; env-only path deprecated flag.

## Verification

- Extend `db:verify-sc-pay-wp1`; add `db:verify-sc-pay-conn-01` (tables, RLS force, deny secret select).
- Disposable: tenant isolation, webhook routing, single non-terminal.

## Security assessment summary

| Risk | Mitigation |
|------|------------|
| Secret exfil via SQL | No SELECT on secret table; DEFINER decrypt in-process only |
| Cross-tenant webhook | Intent lookup scoped tenant; signature required |
| Wrong merchant paid | Amount/currency check on apply (unchanged) |
| Degraded initiates checkout | App+DB reject init when status degraded |
| Late pay reopen cancel | Review table; no auto fulfilment |
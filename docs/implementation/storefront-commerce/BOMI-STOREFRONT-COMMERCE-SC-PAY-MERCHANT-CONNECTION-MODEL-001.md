# Merchant connection model 001

## Entities (proposed)

| Entity | Scope | Purpose |
|--------|-------|---------|
| `commerce_business_payment_connection` | tenant + business | One logical link to a provider merchant account |
| `commerce_business_payment_connection_secret` | connection | Encrypted credential material (versioned rows) |
| `commerce_business_payment_connection_event` | connection | Audit: created, verified, rotated, revoked, failed_verify |
| `commerce_storefront_payment_provider_enablements` | storefront | **Existing** — which providers/modes are offered (references connection id in proposed amendment) |
| `commerce_payment_intents` | order | **Existing** — add `connection_id`, `payment_method`, `checkout_mode` |

### Relationship rules

- A **business** may have **multiple** connections (e.g. Moniepoint POS + Paystack online), possibly multiple per provider only if owner approves OD-CONN-02.
- A **storefront** enablement references **at most one connection per provider key** for a given checkout mode family (configurable).
- An **order** records the **payment method policy** at placement (cash-on-delivery, online_prepaid, manual_offline) — drives OD-PAY-01.
- An **intent** binds to **one connection** + provider reference; retries may create **new** intent rows (OD-PAY-01).

## Connection lifecycle

| State | Meaning | Checkout |
|-------|---------|----------|
| `draft` | Started, secrets incomplete | Hidden |
| `pending_verification` | Secrets saved, verify job not passed | Hidden |
| `active` | Verify succeeded | Eligible if capability + storefront enabled |
| `degraded` | Verify stale / provider error | Fail-closed or last-known per policy |
| `revoked` | Owner disabled | Hidden; webhooks rejected |
| `expired` | Rotation deadline missed | Hidden |

## Ownership checks

Every lookup: `tenant_id` + `business_id` from session context must match connection row. Storefront paths: connection must be **enabled** for order's storefront via enablement join. Webhook ingest: resolve intent → connection → secret; reject if business/storefront revoked.

**Pattern:** mirror `commerce_payment_operator_assert` / `bomi.payment_operator_assert` (`007`) for configure; extend for `commerce.payment.connect`.

## Merchant identifiers (non-secret)

Store in connection row (plaintext ok): provider merchant id, terminal group id (Moniepoint), Paystack business id, webhook endpoint id if provider assigns one, display label, environment (`test`|`live`).

## Webhook association

**Today:** single URL per provider on staging (`BOMI-STOREFRONT-COMMERCE-SC-PAY-WP7-EXECUTION-RUN-LOG-001.md`).  
**Target:** provider sends to BOMI URL; BOMI uses **reference + optional merchant id in payload** to locate connection. Paystack: subaccount/ metadata on initialize (adapter). Moniepoint: POS contract TBD — may require per-merchant subscription URL (flag in gap assessment).

## Settlement ownership

Document in business connection terms: funds settle to **business merchant account** per provider agreement. BOMI does not hold funds. Platform fees (if any) are **OD-SETTLE-01** — outside SC-PAY adapter.

## Audit

Append-only `connection_event` with actor, reason, redacted diff (key ids rotated, not values).

## Mapping from current schema

| Today | Tomorrow |
|-------|----------|
| `payment_settings.enabled` | Storefront still has master payments on/off |
| `enablements.config` jsonb | Non-secret provider options only |
| Env `PAYSTACK_*` | Connection secret or WP7 transitional platform profile |
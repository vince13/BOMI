# Merchant connection model 001

**Revision:** 1.1 — design closure

## Entities

| Table | Scope | Purpose |
|-------|-------|---------|
| `commerce_business_payment_connection` | tenant + business | Provider link; public merchant ids; `environment` test/live; `status` |
| `commerce_business_payment_connection_secret` | connection | Encrypted credential blobs (versioned) |
| `commerce_business_payment_connection_event` | connection | Audit trail |
| `commerce_business_payment_policy` | business | `cod_allowed` default false (proposed `0046`) |
| `commerce_storefront_payment_policy` | storefront | `cod_restricted` — may only tighten COD |
| `commerce_storefront_payment_provider_enablements` | storefront | **Existing** + `connection_id`, allowed `checkout_modes` |
| `commerce_payment_intents` | order | **Existing** + `connection_id`, `payment_method`, `checkout_mode` |
| `commerce_payment_late_success_review` | order/intent | Late success after terminal order state (proposed `0046b`) |

## Multiple providers and accounts

| Rule | Detail |
|------|--------|
| Multiple providers | **Allowed** (e.g. Moniepoint + Paystack) — owner accepted |
| Multiple connections **same provider** | **Allowed** where necessary (e.g. two outlets); enablement picks **one connection per provider per storefront** unless OD-ARCH-03 limits raised |
| Checkout mode family | `online` (redirect/inline), `pos` (pos_push/terminal/transfer_notification) — one active connection per family per storefront enablement set |

## Connection lifecycle

| Status | New checkout | Webhooks for existing intents |
|--------|--------------|-------------------------------|
| `draft` | No | No |
| `pending_verification` | No | No |
| `active` | Yes (if capability + enablement) | Yes |
| `degraded` | **No** (owner refinement) | **Yes** — verify signature with **active** secret version; apply if valid |
| `revoked` | No | **No** — 401; events logged |
| `expired` | No | No (rotation deadline) |

**Degraded entry:** verify job failure, provider outage flag, or approaching secret expiry — operator notified.

**Revocation:** immediate; zeroize secrets; intents in-flight rely on already-posted events only.

## Ownership checks

- JWT operators: `tenant_id` + `business_id` match connection.
- Storefront HMAC: order's storefront enablement must reference connection id.
- Webhook: resolve intent by `provider_reference` → `connection_id` → tenant; reject cross-tenant.
- DEFINER: `bomi.payment_connection_assert(business_id, permission)` (proposed `0048`).

## Webhook association

See [webhook routing design](BOMI-STOREFRONT-COMMERCE-SC-PAY-WEBHOOK-ROUTING-DESIGN-001.md).

## Settlement

Business merchant account per provider agreement; BOMI records transaction state only.

## Audit events

`created`, `secrets_updated`, `verified`, `verify_failed`, `degraded`, `rotated`, `revoked`, `reactivated`.
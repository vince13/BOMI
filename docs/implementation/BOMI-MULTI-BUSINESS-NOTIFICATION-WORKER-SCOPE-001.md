# Notification worker — operating-business scope (Tranche 3.2 decision)

**Status:** **Deferred** — remain **tenant-scoped** until trusted business resolution is implemented.

## Data model

- Notifications: `commerce_notifications` → `commerce_orders` → `commerce_storefronts`.
- `commerce_storefronts.business_id` exists (migration `0030_storefront_commerce_foundation.sql`).
- `bomi.notification_get_context(notification_id, lease_token)` returns tenant-safe rendering fields only; **does not return `business_id`**.

## Why business context is not injected today

1. Worker role `bomi_notification_worker` runs without session operating GUC.
2. Inferring business from notification JSON or client-supplied fields would be **untrusted**.
3. Product has not defined business-scoped notification policy (per-business templates, audit, opt-out).

## Prerequisite for business-scoped worker

1. Extend `notification_get_context` (or adjacent SECURITY DEFINER) to return `storefront.business_id` from the **join**, with same lease checks.
2. Set worker session GUCs (`bomi.operating_business_id`, tenant) from that row before any app-tier side effects.
3. Add disposable tests: two storefronts / businesses; worker context must not leak cross-business content.

## Authorised behaviour (unchanged)

- Lease-gated processing; tenant RLS on commerce tables; no cross-tenant reads.
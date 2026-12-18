# Storefront route and permission audit (WP03)

**Date:** 18 Dec 2026  
**Code baseline:** post-`5d48430` + tranche 1.1 navigation/panel changes

## Customer-facing routes

| Route | Access | Store/business selection | Notes |
|-------|--------|--------------------------|-------|
| `/store/[slug]` | **Public** (no BOMI login) | **Single-slug template:** `loadPublicStorefrontData` only resolves slug equal to `STOREFRONT_TEMPLATE_SLUG` env | Other slugs → not found / not configured. See `apps/web/src/lib/storefront-public.server.ts` |
| `/store/[slug]/notifications/opt-out` | Public | Same slug restriction | |
| BFF `/api/store/[slug]/*` | Public → signed server→Render API | Template signing secret server-side | Checkout/payments BFF routes exist; provider activation deferred (SC-PAY) |
| `/store/demo` | Linked from `/storefront` dashboard | Demo/sample when `BOMI_STOREFRONT_DEMO_MODE=1` | Template exploration, not tenant data |

**STOREFRONT_TEMPLATE_SLUG limitation:** **Still applies.** One configured slug per deployment environment for the signed public template, independent of how many storefront records exist in the database.

## Business / operator routes (authenticated app)

| Route | Purpose | Permission enforcement |
|-------|---------|------------------------|
| `/storefront` | List/create storefronts | `MODULE_ACCESS` prefix `/storefront` (`nav-access.ts`) |
| `/storefront/[id]` | Setup hub, publish, **new public access panel** | API `commerce.storefront.write` / catalogue permissions on mutations |
| `/storefront/[id]/preview` | **Authenticated customer preview** (no provider required) | Same as workspace load |
| `/storefront/[id]/catalogue` | Product management | `commerce.catalogue.*` |
| `/storefront/[id]/delivery` | Delivery zones | `commerce.delivery.write` |
| `/storefront/[id]/payments` | Payments manager (readiness, enablements) | **`commerce.payment.read`** (API); nav now includes this code |
| `/storefront/[id]/notifications` | Notification settings | `commerce.notification.read` |
| `/orders` | Operator order workspace | `commerce.order.read` / `manage` |

## Why the Storefront link may be missing

1. **Sidebar filter** (`filterNavGroups` in `apps/web/src/app/(app)/layout.tsx` chain): user lacks **all** of:
   - `commerce.storefront.write`, `commerce.catalogue.read`, `commerce.delivery.write`, `commerce.order.read`, `commerce.notification.read`, **`commerce.payment.read`** (added tranche 1.1).
2. **No commerce grants** at any scope → Commerce group hidden entirely.
3. **Not** hidden by onboarding alone unless API denies storefront list (shows error callout on `/storefront`).
4. **Direct navigation:** `/storefront` still hits API; without grants → empty state or 403 message, not a bypass.

## Roles (typical)

| Role pattern | See nav? | Inspect customer view? |
|--------------|----------|-------------------------|
| Business owner with commerce grants | Yes | `/storefront/[id]/preview` + optional `/store/[slug]` if env configured |
| Inventory/procurement only (`inventory.read`) | **No** Commerce nav | Use operations routes only |
| `commerce.order.read` only | Yes (Commerce) | Orders + storefront list depending on grants |

## Payment provider not required for

- Authenticated **preview** (`StorefrontExperience` with `preview` prop).
- Operator catalogue/delivery setup.

## Payment provider required for

- Live checkout completion on public template (intents, webhooks) — **SC-PAY deferred**.

## Tranche 1.1 UX correction

- `StorefrontPublicAccessPanel` on `/storefront/[id]` — permission-correct, tenant-scoped, explains preview vs public template env.
- `commerce.payment.read` added to `/storefront` nav visibility (operators with payment read-only can discover workspace).
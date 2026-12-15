# BOMI Storefront Commerce — SC-ORD quote, order, idempotency, tracking and operations

**Status:** **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** (owner decision recorded 14–15 December 2026); hosted staging migration `0033` applied and operator endpoints verified; complete hosted public customer journey **not verified**
**Date:** 14 December 2026; owner acceptance recorded 15 December 2026
**Workstream:** G — Storefront Commerce
**Package:** SC-ORD — Quote, Order, Idempotency, Tracking and Operations
**Implementation authority:** Owner directive of 14 December 2026 authorised SC-ORD implementation on the accepted SC-FND/SC-REG/SC-CAT/SC-DEL foundation and staging changes within the no-production/no-payment/no-notification boundaries.
**Owner acceptance:** The owner formally accepted **SC-ORD — Quote, Order, Idempotency, Tracking and Operations** as **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** in the Workstream G owner approvals directive (recorded 15 December 2026). Local acceptance does not imply hosted public-storefront verification; the complete hosted signed customer journey remains blocked on owner infrastructure configuration and is not recorded as verified.

---

## 1. Delivered capabilities

### 1.1 Operator order-management workspace

- New Commerce navigation entry **Orders** (`/orders`) with permission-aware navigation and route guard (`commerce.order.read` / `commerce.order.manage`).
- Order list with search (reference, customer name, phone, email), status, storefront, branch, fulfilment method and date-range filters; filter state is URL-addressable and resettable.
- Summary indicators for visible/new/in-progress/completed orders; clear empty state when no orders or no filter matches.
- Order detail at `/orders/[reference]` (uses public order reference in the URL, not raw UUIDs as the user-facing identifier) showing:
  - customer-safe order reference, status, fulfilment method, placed date/time and total;
  - customer contact summary and branch/storefront name;
  - line snapshots with product, variant, option values, SKU, quantity, unit price and line total;
  - delivery address/zone or collection point and requested time;
  - fulfilment/lifecycle action panel and operator assignment;
  - full operator event timeline with from/to status, reason and actor type;
  - read-only notice for `commerce.order.read`, restricted/error/empty/loading states, responsive desktop/mobile layout.
- Operator actions use the existing `/api/bomi` authenticated proxy and CSRF/origin protection; no raw internal IDs are rendered as normal identifiers.

### 1.2 Order lifecycle and transition controls

The accepted SC-FND transition map remains authoritative in `@bomi/contracts` and is enforced server-side by `updateOrderStatus` with business rules:

| From | Permitted next states | Additional rules |
| --- | --- | --- |
| `pending` | `confirmed`, `cancelled`, `rejected` | New order accepted, rejected or cancelled |
| `confirmed` | `preparing`, `cancelled` | Accepted order moves to preparation |
| `preparing` | `ready`, `cancelled` | Preparation completes |
| `ready` | `out_for_delivery` (delivery only), `completed` (collection only), `cancelled` | Delivery must be dispatched; collection may be marked collected |
| `out_for_delivery` | `completed`, `cancelled` | Delivery completion allowed |
| `completed`, `cancelled`, `rejected` | terminal | No further transitions |

- `allowedTransitions` is computed by the API for the order's status and fulfilment method and returned to the operator UI, so actions shown are valid choices only.
- Invalid transitions return `409 order_status_not_allowed`; arbitrary status PATCH/POST bypasses are not provided.
- Operator status updates perform an advisory transaction lock per order, re-read the current status, conditionally update `WHERE id = $1 AND status = $3`, insert exactly one event and audit row, and return the refreshed detail.
- Payment status remains separate (`payment_status`); no payment success, refund provider or payment transition is simulated. Future SC-PAY can attach to order/payment records without changing this state machine.

### 1.3 Idempotency and concurrency hardening

- **Idempotent submissions:** existing `Idempotency-Key` fingerprints are retained; identical retries return the same order with `idempotentReplay: true` and no second order/event; conflicting payloads return `409 idempotency_conflict`. Concurrent identical submissions use a quotation advisory lock + post-lock idempotency lookup and `INSERT ... ON CONFLICT (storefront_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING *`; a concurrent winner returns one order and one `order_placed` event.
- **Quote conversion:** quote advisory lock (`commerce-quote:<id>`) serializes conversion attempts without relying on public RLS update access; a quote can only be converted once (existing partial unique quote index + `storefront_convert_quote` function); concurrent/reused quote returns `quote_expired`.
- **Last-item stock concurrency:** `createOrder` takes transaction-scoped advisory locks for all variant IDs in the order (sorted to avoid deadlock), re-reads finite `commerce_availability.quantity` rows and calls `bomi.commerce_variant_committed_quantity(variant)` (SECURITY DEFINER aggregate for the current tenant, excluding cancelled/rejected orders). An order that would exceed the remaining quantity returns `409 item_unavailable`; null quantity remains unlimited.
- **Last delivery-slot concurrency:** existing `assertSlotAvailable` transaction advisory lock per slot/date remains in place and counts committed non-terminal orders; concurrent bookings of a capacity-1 slot yield one `201` and one `409 slot_full`.
- **Duplicate operator actions / cancellation races:** per-order advisory lock + conditional status update ensures exactly one winner and one status event; duplicate or racing actions return `409 order_status_not_allowed`.
- **Network retry after uncertain response:** repeating the same idempotency key returns the original order without creating a duplicate; no duplicate line/event/consent rows.
- **Transactional reliability:** all order writes remain inside the request transaction; failed work rolls back; nonce acceptance remains independently committed as accepted.

### 1.4 Customer-safe guest tracking

- Public create-order and guest-tracking responses now use the explicit customer-safe `CommerceGuestOrderResult` projection:
  - included: `reference`, `status`, `paymentStatus`, customer `contactName`, currency/totals, fulfilment method, `requestedFor`, `placedAt`/`cancelledAt`, line product/variant/option/quantity/price snapshots, and customer-safe events (`order_placed` and `status_*` only, each with `eventType` + `occurredAt`), plus one-time guest token/expiry on first creation/idempotent replay rules.
  - excluded: internal order/storefront/business/customer/zone/slot/collection UUIDs, contact email/phone, delivery address, assignment/staff data, audit/operator/internal event payloads, token hashes and operator identifiers.
- Guest access still requires a high-entropy token stored only as SHA-256 hash with configurable expiry (default 30 days); missing/wrong/cross-storefront/expired tokens return `404 order_not_found` without disclosure. Token remains httpOnly cookie/BFF header rather than URL; not included in guest response.
- Registered accounts remain disabled/optional; guest checkout remains default.
- Template tracking view continues to show correct current status and progress; confirmation uses the customer's own name/order from the safe response.

### 1.5 Fulfilment and operator assignment

- Delivery vs collection fulfillment details exposed with storefront/branch/zone/collection-point names (IDs never shown in UI).
- Migration `0033_storefront_order_operations.sql` adds nullable `commerce_orders.assigned_user_account_id` with active-membership trigger guard and supporting indexes.
- `POST /api/v1/commerce/orders/:id/assign` assigns/unassigns only active tenant members holding an order read/manage grant at tenant or business scope; duplicates do not add duplicate events; assignment is audited (`commerce.order_assigned`) and recorded as `order_assigned` internal event; never exposed to public tracking.
- `GET /api/v1/commerce/order-operators?businessId=...` lists eligible active operators (display label from active workforce member legal name or "Team member"), requires `commerce.order.manage`, and is used by the operator action panel.
- Order list/detail include storefront/branch names, lifecycle state, event history and action availability; empty work views remain explicit.
- No dispatch provider, driver routing, external logistics dependency or D Sams-specific workflow is introduced.

### 1.6 Architecture and contract changes

- New additive migration: `database/migrations/0033_storefront_order_operations.sql` (assignment column + 4 indexes + assignment guard trigger + `bomi.commerce_order_operators(uuid)` + `bomi.commerce_variant_committed_quantity(uuid)`, with function grants).
- Backend:
  - `apps/server/src/modules/commerce/application/orders.ts`: widened list filters, operator details/events/allowed transitions, safe guest projection, atomic status/assignment, operator directory, concurrency hardening.
  - `apps/server/src/api/commerce.controller.ts`: `GET /order-operators`, `POST /orders/:id/assign`; existing order list/status routes extended.
  - Contracts `packages/contracts/src/storefront-commerce.ts`: `CommerceGuestOrderResult`, `CommerceOperatorOrderResult`, event/line types, `allowedTransitions`.
  - Validation `packages/validation/src/storefront-commerce.ts`: operator order query filters, assignment schema, operator query schema.
- Frontend:
  - `apps/web/src/app/(app)/orders/page.tsx`, `orders/[reference]/page.tsx`, `orders/loading.tsx`
  - `apps/web/src/components/orders/OrderStatusBadge.tsx`, `OrderActionPanel.tsx`
  - `apps/web/src/lib/orders.server.ts`
  - Nav/access updates for `/orders`
  - Existing `StorefrontExperience` order view type updated for the safe guest result.
- No existing SC-FND/SC-REG/SC-CAT/SC-DEL table or calculation was rebuilt or weakened.

## 2. Verification results

- **Disposable PostgreSQL suite:** `66/66` checks passed (fresh schema through `0034`/`030` and existing-0029 baseline upgrade; 24 Jest application/HTTP tests including 6 acceptance tests and 5 SC-ORD HTTP tests).
- **SC-ORD HTTP coverage (`storefront-orders-http-database.spec.ts`):** lifecycle rules for delivery/collection, invalid transition denial, operator detail/filtering/events, concurrent last-item stock (one success/one `item_unavailable`), concurrent last-slot booking (one success/one `slot_full`), concurrent idempotent retries (one order/one token/one event), conflicting/reused quote, concurrent duplicate operator confirm/cancel (one event), customer-safe tracking response/forbidden internal fields/wrong token/sibling storefront/expired token, read-only permission denials, operator assignment/duplicate/unassign/invalid candidate.
- **Full Jest:** `66` passed suites / `251` passed tests; `12` skipped suites / `52` skipped tests (`303` total).
- **Browser E2E:** `7/7` passed (`storefront-demo.spec.ts` 4 + `storefront-orders.spec.ts` 3), covering desktop/mobile orders list/detail, filters, status action, assignment, read-only/restricted/empty states and preview isolation.
- **New SC-ORD screenshots:** `orders-list-desktop.png`, `orders-detail-desktop.png`, `orders-detail-mobile.png`.
- **Typecheck, production build, ESLint changed files, Prettier, `git diff --check`:** passed.
- **Hosted staging migration 0033:** applied after backup `.local/backups/bomi-staging-pre-sc-ord-20261214.dump`; `pnpm db:verify-sc-ord` postflight `ok:true` (assignment column, 4 indexes, trigger, both functions and `bomi_app` EXECUTE).
- **Hosted staging code deployment:** commit `af7349c6b3d402add7b84ceae10497dc03d4292c` pushed to `origin/main` and deployed; OpenAPI exposes `/order-operators` and `/orders/{id}/assign`, authenticated list/operator checks return `200`, missing assign returns `404`, unauthenticated routes return `401`; `/orders` web redirects to login. Full hosted public storefront remains blocked on owner Render/Vercel env and geography decision.
- **Local acceptance status:** SC-ORD is **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** (owner directive recorded 15 December 2026). Hosted operator endpoints/migration are verified on staging; the complete hosted public customer journey is not verified and remains blocked on owner Render/Vercel/R2/geography configuration.

## 2.1 Owner acceptance record

| Field | Record |
| --- | --- |
| Package | SC-ORD — Quote, Order, Idempotency, Tracking and Operations |
| Acceptance status | **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** |
| Owner directive | Workstream G owner approvals and execution authorisation, recorded 15 December 2026 |
| Accepted scope | Operator order workspace, lifecycle/transition controls, assignment, customer-safe tracking, idempotency/concurrency hardening, stock/slot race handling, migration `0033`, tests and evidence |
| Preserved boundary | Local acceptance only; hosted public commerce/production remains separately gated and the complete hosted customer journey is not claimed verified |
| Remaining deferred scope | SC-PAY, SC-NOT, SC-INT/D Sams, dispatch foundations, customer accounts/history, SLA/cancellation/refund policy, advanced fulfilment automation and any production launch |

Registers updated for this acceptance: `approval-register.md`, `implementation-register.md`, `BOMI-MIGRATION-REGISTER-001.md`, `deferred-scope-register.md`, `phase-register.md`, `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-MATRIX-001.md`, `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-REPORT-001.md`, `BOMI-STOREFRONT-COMMERCE-OWNER-SUMMARY-001.md` and `BOMI-STOREFRONT-COMMERCE-STAGING-DEPLOYMENT-REPORT-001.md`.

## 3. Defects fixed during implementation

- Public quote locking via `SELECT ... FOR UPDATE` conflicted with storefront RLS update policy and returned quote-not-found; replaced with transaction advisory lock per quote while retaining qualified select and conditional quote conversion.
- Read-only operator status/assign attempts were filtered to 404 by row-lock RLS; now perform permission check before advisory lock/re-read, yielding explicit `403` while still serializing managers' actions.
- Concurrent same-key retries initially raised generic conflict after unique violation; replaced with `ON CONFLICT DO NOTHING` and post-lock/winner replay so concurrent identical retries return one order/one event.
- Public guest order response previously exposed internal IDs/contact details; replaced with customer-safe projection and tests across create/replay/tracking.
- Last-item reservation was not enforced; added sorted advisory locks + tenant aggregate committed-quantity check and concurrency test.
- Operator list previously lacked filters/names/events/allowed transitions; added server filters, contextual names, event details and UI filtering.

## 4. Deferred scope and next dependencies

- SC-PAY: provider-neutral payment attempts/webhooks/refunds/reconciliation; payment status remains `not_required` in staging; no payment activation.
- SC-NOT: notifications/tracking links (no real customer notifications sent).
- SC-INT/D Sams: independent server-side BFF integration and D Sams guest journey; D Sams untouched at `ef0f3a5`.
- Dispatch foundations (driver assignment/route batches), advanced fulfilment automation, F&B/kitchen order projection contract, SLA/cancellation policy, customer-account order history and customer self-service cancellation remain deferred.
- Owner-approved Nigerian geography was imported to hosted staging on 15 December 2026 (`0034`/`030`; 37 states, 774 LGAs, 7,449 Ebonyi communities; duplicate-name records and owner Ebonyi area/neighbourhood dataset remain exceptions — see `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md`). Unavailable owner Render/Vercel/R2 account access/configuration remains the blocker for the complete hosted synthetic customer journey (see `BOMI-STOREFRONT-COMMERCE-STAGING-DEPLOYMENT-REPORT-001.md`).
- Production launch, real customer orders, payments, notifications and public production storefront remain separately gated.

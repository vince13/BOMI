# OD-PAY-01 — Payment and fulfilment policy (proposal)

**Status:** Proposed — **not implemented**  
**Problem:** `updateOrderStatus` (`orders.ts`) does not read `payment_status`. Intents do not set `pending` on create (`007`). Global provider enable ≠ per-order payment requirement.

## Order payment methods (proposed taxonomy)

| Method code | Description | Fulfilment default |
|-------------|-------------|--------------------|
| `online_prepaid` | Customer must complete online/POS-confirmed electronic payment before normal fulfilment | **Block** until `payment_status = paid` |
| `cash_on_delivery` | Pay cash on delivery | **Allow** progression per business COD policy |
| `cash_on_collection` | Pay at collection point | **Allow** per policy |
| `manual_offline` | Bank transfer / invoice; operator confirms | **Block** until manual confirm permission |
| `not_required` | No payment step (donations/samples) | Unchanged |

Capture **method on order at creation** (new column or fulfilment metadata — migration in impact doc).

## Scenarios

### 1. Online prepaid

- After order + intent created: set `payment_status = pending`.
- Fulfilment transitions to `confirmed` / `out_for_delivery` / `completed` **require** `paid` unless exception (below).
- Failed/abandoned intent: remain `pending` or move to `failed` per policy; **no** fulfilment.

### 2. Cash on delivery/collection

- `payment_status` may stay `not_required` or `pending` with method cash_*.
- Fulfilment allowed when business enables COD (storefront/business policy flag).
- Optional: mark `paid` only via operator manual confirm at handover.

### 3. Manual/offline

- Intent optional.
- `paid` only via `commerce.payment.operate` manual confirm with audit (permission new or reuse operate).

### 4. Failed/abandoned online

- Provider events → intent `failed`/`abandoned`; order `failed` if still `pending`/`not_required` eligible (`007` failed path).
- Operator may create **new** intent (new idempotency key) — prior intent terminal.

### 5. Authorized exception

- Permission: `commerce.payment.exception` or `commerce.order.manage` + dual control (OD).
- Record: reason, operator id, timestamp, before/after payment_status.
- Does not disable webhook authority for later provider events (late events still idempotent).

## Intent rules (proposed)

| Question | Proposal |
|----------|----------|
| When `pending`? | Order method requires electronic payment **and** intent created OR order placed awaiting payment |
| Multiple active intents? | **No** — one non-terminal intent per order; new attempt supersedes or requires cancel |
| Intent expiry | 30m DB default (`007`); expired intent → `abandoned`; customer may re-init |
| Late webhook | Apply idempotently; if order already `paid`, duplicate ignored |
| Duplicate provider events | Existing `duplicate_ignored` |

## Transitions requiring payment check

Apply when `payment_method` ∈ {`online_prepaid`, `manual_offline`}:

- `pending` → `confirmed`
- Any → `out_for_delivery`
- Any → `completed`
- (Collection paths analogous)

**Current implementation:** none — **gap PAY-AUDIT-002**.

## Roles

| Action | Permission |
|--------|------------|
| Configure COD policy | `commerce.payment.configure` |
| Manual mark paid | `commerce.payment.operate` |
| Payment exception | OD: new permission vs break-glass |
| View intents | `commerce.payment.read` |

## Owner approval

| Item | Approve |
|------|---------|
| Taxonomy + fulfilment rules above | ☐ |
| Exception permission model | ☐ |
| COD defaults for new storefronts | ☐ |
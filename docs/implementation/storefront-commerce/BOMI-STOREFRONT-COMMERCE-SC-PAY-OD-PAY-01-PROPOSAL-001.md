# OD-PAY-01 — Payment and fulfilment policy (final proposal)

**Revision:** Final design closure  
**Status:** **Pending explicit owner sign-off** (architecture direction accepted; tables below are proposed implementation contract)  
**Implements:** ADP-08; owner-directed refinements Dec 2026

## Payment methods (provider-neutral)

| Code | Meaning | Electronic provider? | Default fulfilment gate |
|------|---------|----------------------|-------------------------|
| `online_prepaid` | Card/bank/wallet online checkout | Yes (e.g. Paystack redirect) | Block until `payment_status = paid` |
| `pos_prepaid` | POS/terminal/transfer-notification before fulfilment | Yes (e.g. Moniepoint) | Block until `payment_status = paid` |
| `cash_on_delivery` | Cash on delivery | No | Allow per **business COD** + storefront restrict |
| `cash_on_collection` | Cash at collection | No | Same |
| `manual_offline` | Bank transfer / invoice | Optional intent | Block until manual confirm (`operate`) |
| `not_required` | No payment step | No | Unchanged |

**Rule:** Enabling a provider on a storefront does **not** imply every order uses electronic prepayment.

## COD policy ownership

| Level | Authority |
|-------|-----------|
| **Business** | Master COD enable (`commerce_business_payment_policy.cod_allowed`, proposed `0046`) — **default OFF** |
| **Storefront** | May **disable** COD for a storefront or subset; **cannot enable** COD if business disallows |

## Order `payment_status` state machine (proposed)

| From | To | Trigger |
|------|-----|---------|
| `not_required` | `pending` | Order placed with method requiring payment tracking (optional for COD) |
| `not_required` | `not_required` | `not_required` method |
| `pending` | `paid` | Verified provider event or manual operate confirm |
| `pending` | `failed` | **Operator** cancel payment / abandon checkout policy — **not** automatic on single intent failure |
| `paid` | `refunded` | Future refund OD (out of v1) |
| `failed` | `pending` | New payment attempt authorized (new intent) |

**Owner refinement:** Failed/expired/abandoned **intent** does **not** automatically set order `payment_status = failed`.

## Order fulfilment `status` gates (proposed)

Applies only when `payment_method ∈ { online_prepaid, pos_prepaid, manual_offline }`:

| Transition | Allowed if |
|------------|------------|
| `pending` → `confirmed` | `payment_status = paid` OR valid **`commerce.payment.exception`** audit |
| `confirmed` → `preparing` | Same (if already confirmed under exception, log retained) |
| `ready` → `out_for_delivery` | Same for delivery |
| `*` → `completed` | Same |
| **Any** → `cancelled` | Existing order rules; see late payment below |

**COD methods:** Fulfilment allowed when business `cod_allowed` and storefront has not restricted COD; `payment_status` may remain `not_required` or operator marks `paid` at handover via `operate`.

**Current code:** No gates (`orders.ts`); **not implemented**.

## Payment intent state machine (existing + closure)

Uses existing `payment-types.ts` transitions. Closure rules:

| Situation | Order | Intent | Customer |
|-----------|-------|--------|----------|
| Init created | If method prepaid*: `payment_status → pending` | `created` → `requires_action` | May pay |
| Provider success webhook | `paid` | `succeeded` | Done |
| Provider fail webhook | **No auto order fail** | `failed` | May retry if order still `pending` |
| Expiry (30m default) | Unchanged | `abandoned` | New intent (new idempotency key) |
| Superseded attempt | Unchanged | Prior terminal `abandoned`/`cancelled` (new status reason) | New intent |
| Second non-terminal | **Rejected** at DB/app | Only one non-terminal per order | — |

## Retries and supersession

1. Customer or operator starts new attempt → new `Idempotency-Key` → new intent row.
2. Prior non-terminal intent → transition to `abandoned` with reason `superseded` (app/DB).
3. **Provider references are immutable** per intent row; never reuse reference across intents.
4. Webhooks always match by `provider_reference` → intent id (existing).

## Late / duplicate provider events

| Case | Behaviour |
|------|-----------|
| Duplicate event id | `duplicate_ignored` (existing `007`) |
| Late success, order `pending` | Apply → `paid` |
| Late success, order `cancelled` | Apply to intent/`paid` **if** amount valid → create **`commerce_payment_late_success_review`** (proposed `0046b`) — **do not** change order to `confirmed` or reopen fulfilment automatically |
| Late success, order `completed` | Review case + operator reconcile |

## Cancellation vs payment failure

- **Order cancellation** is explicit operator/customer action (`status → cancelled`).
- **Intent failure** does not cancel order by default; order may stay `pending` for retry.
- **Retry eligibility:** order `pending`, not `cancelled`, connection `active`, method still prepaid*.

## POS verification (Moniepoint / `pos_prepaid`)

| Requirement | Rule |
|-------------|------|
| Checkout | `pos_prepaid` + Moniepoint connection + mode `pos_push` \| `terminal` \| `transfer_notification` |
| Customer UX | Await POS/transfer confirmation (existing adapter payload) |
| Proof of payment | **Webhook** with verified signature (when contract evidenced) OR operator `operate` verify + exception audit |
| Until Moniepoint signature contract | Webhooks **fail-closed**; `pos_prepaid` checkout may use **mock connection only** in INT-01; production Moniepoint requires **OD-MONIE-01** |
| Pull verify | `verifyTransaction` when outbound wired; inconclusive → rely on webhook or manual operate |

## Permissions and audit

| Action | Permission |
|--------|------------|
| Fulfilment break-glass when unpaid | **`commerce.payment.exception`** (mandatory audit row) |
| Manual mark paid (manual_offline / COD handover) | `commerce.payment.operate` |
| Configure COD / payment settings | `commerce.payment.configure` |
| Connect merchant | `commerce.payment.connect` |

Audit payload: actor, order id, intent id, reason, before/after `payment_status` and fulfilment `status` if changed.

## Owner sign-off (implementation gate)

| Item | Approve |
|------|---------|
| Payment method taxonomy (incl. `pos_prepaid`) | ☐ |
| Order/intent/late-success tables above | ☐ |
| COD business-default-off + storefront restrict-only | ☐ |
| No auto order-fail on intent failure | ☐ |
| Late success → review case, no silent fulfilment | ☐ |
| `commerce.payment.exception` for fulfilment break-glass | ☐ |
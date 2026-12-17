# SC-PAY-INT-01 scope revision 002

**Prior:** INT-01 mock-first Paystack-checkout implication (superseded)  
**Now:** Provider-neutral integration package — mock connections, Moniepoint-shaped flows where applicable

## Package goal

Deliver end-to-end **commerce payment experience** (customer + operator) on **mock provider connections** without Paystack or Moniepoint live credentials.

## In scope

| Workstream | Deliverables | Schema? |
|------------|--------------|---------|
| **INT-01a** Connection infra (mock) | CRUD APIs, encrypt/decrypt, status, audit events | **Yes** (0043+ proposal) |
| **INT-01b** Operator UX | Payments tab: connections, storefront enablements, credential status | No |
| **INT-01c** OD-PAY-01 (approved subset) | `payment_method` on order; fulfilment gates for `online_prepaid` | Yes |
| **INT-01d** Customer checkout | Method selection; BFF `payments/intents`; mock redirect simulation page | No |
| **INT-01e** Return/poll UX | Pending/success/fail; no redirect-trust | No |
| **INT-01f** Order ops | List payment badges; intent link on detail | No |
| **INT-01g** Reconcile (mock) | HTTP operate reconcile using existing verification module | No |
| **INT-01h** Tests | Disposable tenant isolation; Playwright mock checkout E2E | No |

## Out of scope

- Paystack outbound on Render (WP7).
- Moniepoint live webhooks.
- Refunds production.
- `online_payment` capability DB unlock (until owner).
- D Sams app changes.

## Provider-specific packages (after INT-01)

| Package | Depends | Credentials |
|---------|---------|-------------|
| **SC-PAY-PAYSTACK-CONN-01** | INT-01a, ADP approve | Business or WP7 transitional |
| **SC-PAY-MONIEPOINT-CONN-01** | INT-01a, signature evidence | Owner Moniepoint docs |

## Acceptance criteria

1. Business can create **mock** connection → enable on storefront → customer completes mock checkout → webhook/test hook marks order `paid`.
2. Fulfilment blocked for `online_prepaid` until paid (OD-PAY-01).
3. No secret in API responses; cross-tenant connection read denied (tests).
4. Playwright: order → pay → confirmation shows **server** payment state.

## Test strategy

- Extend `storefront-payments-http-database.spec.ts` patterns with connection id.
- New disposable script: connection isolation cases.
- Playwright against demo + template slug with mock connection fixture.
# SC-PAY-INT-01 scope revision 002

**Revision:** 002.2 — **OD-INT-01 APPROVED** (17 December 2026)

**Status:** **AUTHORIZED — implementation in progress** (local/repo/disposable only).  
**Approval:** [OWNER-APPROVAL-RECORD-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-APPROVAL-RECORD-001.md)

## Preconditions (satisfied)

| Gate | Status |
|------|--------|
| Architecture ADP-01–08 | Accepted |
| OD-PAY-01, OD-CRED-01 (staging), OD-CRED-03, OD-CONN-01, OD-EXCEPTION-01, OD-COD-01, OD-MONIE-02 | Approved |
| OD-INT-01 | Approved (bounded) |

WP7 **not** a prerequisite. **Not authorized:** hosted SQL, deploy, credentials, provider APIs, webhooks, transactions, WP7 gates.

## Implementation sequence

| Phase | ID | Deliverable | Depends |
|-------|-----|-------------|---------|
| 1 | INT-01a | Migrations 0043–0049 (as approved); connection CRUD; encrypt; audit; mock verify | OD-CRED-01 |
| 2 | INT-01a2 | Webhook resolution by reference + connection secret (mock) | 1 |
| 3 | INT-01c | `payment_method` on order; COD policy tables; fulfilment gates; late-success review handler | OD-PAY-01 |
| 4 | INT-01b | Operator Payments UI (connections, enablements, status) | 1 |
| 5 | INT-01d | Customer method selection; BFF intents; mock pay page | 3, 1 |
| 6 | INT-01e | Poll/return UX; `pos_prepaid` await UI | 5 |
| 7 | INT-01f | Order list/detail payment badges | 3 |
| 8 | INT-01g | Reconcile HTTP + `commerce.payment.operate` | 1 |
| 9 | INT-01h | Disposable isolation + Playwright E2E | 5–8 |

## Acceptance criteria

1. Mock **connection** (not env) → storefront enablement → `online_prepaid` or `pos_prepaid` checkout → webhook/test → order `paid`.
2. Fulfilment blocked for prepaid* until `paid`; **`commerce.payment.exception`** audited break-glass works.
3. Intent fail/expire does **not** auto-fail order; retry with new idempotency works; only one non-terminal intent.
4. Late success on cancelled order creates **review** row; order stays cancelled.
5. **Degraded** connection: init rejected; webhook for existing reference still applies (mock).
6. Business `cod_allowed=false` blocks COD; storefront cannot override.
7. No secrets in API; cross-tenant connection denied (automated tests).
8. Playwright: confirmation reflects **server** payment state.

## Test gates (must pass before INT-01 complete)

| Gate | Command / artefact |
|------|-------------------|
| Connection disposable | `test:sc-pay-conn-disposable` (new) |
| WP1–WP2 regression | `test:sc-pay-wp1-disposable`, `test:sc-pay-wp2-http-disposable` unchanged pass |
| HTTP payment suite | extend `storefront-payments-http-database.spec.ts` |
| Playwright | storefront mock checkout spec (new) |

## Out of scope (unchanged)

WP7 execution, live Paystack/Moniepoint, refunds, D Sams app, `online_payment` capability unlock (OD-CAP-01 deferred).
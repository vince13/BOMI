# Multi-provider SC-PAY roadmap 001

## Phase 0 — Owner review (now)

Architecture package + OD-PAY-01 + owner decision register. **No code.**

## Phase 1 — Architecture decisions approved

ADP-01..08, OD-PAY-01, credential custody. WP7 may proceed in parallel at Gate A.

## Phase 2 — Merchant connection infrastructure (INT-01a)

Migrations 0043+; connection CRUD; mock adapter factory; per-connection webhook secret for mock. **Independent of Paystack.**

## Phase 3 — OD-PAY-01 + operator/customer UX (INT-01b–h)

Provider-neutral checkout; fulfilment gates; Playwright mock E2E. **Independent of WP7.**

## Phase 4 — WP7 Paystack sandbox (optional parallel)

Bounded platform-credential sandbox on staging — **does not** satisfy business-owned prod. Validates adapter/webhook apply path only.

## Phase 5 — Paystack business connections (SC-PAY-PAYSTACK-CONN-01)

Migrate off platform `PAYSTACK_*` for pilot businesses; connection verify; redirect checkout for businesses selecting Paystack.

## Phase 6 — Moniepoint connection (SC-PAY-MONIEPOINT-CONN-01)

**Priority for Moniepoint-preferring businesses:** obtain signature contract evidence → implement `verifyMoniepointPosWebhook` → POS/transfer flows in customer UX → staging pilot.

## Phase 7 — Tenant-isolated staging E2E

Multi-business fixtures; cross-tenant tests; hosted regression including payment_method matrix.

## Phase 8 — Controlled business pilot

Selected businesses; live connections per OD; monitoring runbooks.

## Phase 9 — Production authorization

Separate owner gate: `sk_live_`, live webhooks, refunds policy, SC-NOT payment events.

```mermaid
flowchart LR
  P0[Owner review]
  P2[Connections INT-01a]
  P3[Neutral UX INT-01]
  P4[WP7 sandbox optional]
  P5[Paystack conn]
  P6[Moniepoint conn]
  P7[Staging E2E]
  P8[Pilot]
  P0 --> P2 --> P3
  P3 --> P6
  P3 --> P5
  P4 -.-> P5
  P5 --> P7
  P6 --> P7
  P7 --> P8
```

**WP7 is not a prerequisite** for Phases 2–3.
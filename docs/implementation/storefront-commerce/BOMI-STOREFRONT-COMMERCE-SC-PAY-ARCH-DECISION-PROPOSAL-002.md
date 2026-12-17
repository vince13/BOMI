# Architecture Decision Proposal 002 — Business-owned multi-provider SC-PAY

**Revision:** 002.1 — design closure (17 December 2026)  
**Package commit baseline:** `455265d7ce8f2a72e2994063ea5daa80eef36d0d`

## Accepted architecture direction (owner — not subject to re-litigation)

| ID | Decision | Status |
|----|----------|--------|
| ADP-01 | **Business-owned** merchant connections; BOMI encrypts and enforces policy | **Accepted** |
| ADP-02 | Three layers: connection → storefront enablement → order payment method | **Accepted** |
| ADP-03 | Multiple **providers** per business; **multiple merchant accounts per provider** where necessary | **Accepted** |
| ADP-04 | Server-only encrypted vault per connection; platform `PAYSTACK_*` **transitional test only** (WP7) | **Accepted** |
| ADP-05 | Provider-neutral payment core preserved (`007` apply, webhook role, adapters) | **Accepted** |
| ADP-06 | Provider behaviour only in adapters + capability registry | **Accepted** |
| ADP-07 | Moniepoint POS-class paths first-class; Moniepoint online redirect remains disabled until evidenced | **Accepted** |
| ADP-08 | Fulfilment gated by **per-order payment method** (OD-PAY-01) | **Accepted direction** — policy detail requires OD-PAY-01 sign-off |

**Settlement:** Funds settle to the **business provider merchant account**. BOMI does not own merchant funds.

## Decision summary (technical implementation of accepted direction)

| ID | Implementation choice |
|----|------------------------|
| ADP-09 | Connection lifecycle includes `degraded`: **no new checkout**; webhooks for in-flight payments still apply |
| ADP-10 | Webhook ingress: **primary** common URL + cryptographic reference resolution; **optional** per-connection URL where provider requires |
| ADP-11 | Permissions: `commerce.payment.connect`, `commerce.payment.configure`, `commerce.payment.operate`, **`commerce.payment.exception`** |
| ADP-12 | Late provider success on **cancelled** order → **review case**, never auto-resume fulfilment |

## Current state (evidence)

Unchanged from revision 002: `payment-env.ts`, `0039` enablements, no `connection_id` on intents (`007`), registry in `payment-provider-registry.ts`.

## Target state

```text
Business ──< PaymentConnection (1..n per provider allowed)
    │
    ├── encrypted secrets (RLS SELECT-denied; DEFINER decrypt path)
    └── audit events

Storefront ──< Enablement (connection_id, checkout modes); COD restrict-only vs business

Order ── payment_method, payment_status, fulfilment status (orthogonal where policy says so)

Intent ── connection_id, provider_reference (immutable), idempotency_key; ≤1 non-terminal per order
```

## Trade-offs (unchanged rationale)

Paystack-first checkout rejected; platform-only merchant rejected; per-tenant Render env rejected.

## Consequences

Migrations `0043`–`0048` ([detailed assessment](BOMI-STOREFRONT-COMMERCE-SC-PAY-MIGRATION-IMPACT-ASSESSMENT-001.md)). Adapter `ConnectionContext` factory. Operator + customer UX in INT-01.

## Alternatives considered

Documented in revision 002 — unchanged.

## ADP approval record

| Approver | ADP-01–08 direction | ADP-09–12 design closure | Date |
|----------|---------------------|--------------------------|------|
| Owner | **Accepted** (review Dec 2026) | ☐ Final sign-off on closure revision | |
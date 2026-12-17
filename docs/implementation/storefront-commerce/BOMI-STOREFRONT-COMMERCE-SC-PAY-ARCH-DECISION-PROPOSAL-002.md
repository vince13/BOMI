# Architecture Decision Proposal 002 — Business-owned multi-provider SC-PAY

**Status:** Proposed — owner approval required  
**Replaces:** Implicit Paystack-first / platform-env merchant model for production

## Decision summary

| ID | Decision | Recommendation |
|----|----------|----------------|
| ADP-01 | Merchant ownership | **Business-owned** provider connections; BOMI stores encrypted secrets and enforces policy, does not own settlement |
| ADP-02 | Configuration layers | **Three layers:** (1) business merchant connection, (2) storefront provider enablement, (3) order checkout method |
| ADP-03 | Multiple providers | **Allow multiple** active connections per business; storefront selects enabled subset; checkout picks eligible method per order |
| ADP-04 | Credential plane | **Server-only** encrypted credential vault keyed by connection id; deprecate platform `PAYSTACK_*` for multi-tenant prod (retain for WP7 sandbox transitional path) |
| ADP-05 | Webhook ingress | **Neutral route** `.../webhooks/payments/:provider` retained; resolve signing secret by **connection** via provider reference / merchant metadata (extend ingest, not N URLs per tenant on provider dashboard where avoidable) |
| ADP-06 | Adapter boundary | All provider quirks in **adapters** implementing `PaymentProviderAdapter` + capability registry sync |
| ADP-07 | Moniepoint priority | **First-class** POS/transfer path before Paystack customer UI; online redirect for Moniepoint **disabled** until evidenced (see gap assessment) |
| ADP-08 | Fulfilment | **OD-PAY-01** order-method-specific payment requirements before auto-gating fulfilment |

## Current state (evidence)

- **Platform env credentials:** `apps/server/src/modules/commerce/application/payment-env.ts` — `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SIGNING_SECRET`, `MONIEPOINT_WEBHOOK_SECRET`.
- **Status helper not exposed:** `resolveProviderCredentialStatus()` in `payment-credentials.ts` — global env only.
- **Storefront-scoped enablement:** `commerce_storefront_payment_provider_enablements` (`0039`) — `config jsonb` redacted on read (`payment-config-validation.ts`), not encrypted merchant secrets today.
- **Intent creation:** `commerce_create_payment_intent` selects provider from storefront settings + eligibility helpers (`007`) — no business connection id on intent row today.
- **Registry capabilities:** DB seed in `0039` aligns with `payment-provider-registry.ts`.

## Target state

```text
Business ──< MerchantConnection (provider, status, merchant ids, encrypted secrets)
    │
    └──< StorefrontEnablement (which connections/modes allowed on this storefront)
              │
              └── Checkout (order.payment_method + provider connection) → Intent → Adapter
```

## Rationale

- **PAY-AUDIT-020** (platform vs business merchant) becomes a **hard blocker** for multi-business production under current env model.
- D Sams / Moniepoint preference requires **connection model** before Paystack redirect checkout.
- WP7 bounded sandbox may continue with **transitional platform test keys** without adopting that as production architecture.

## Consequences

- New migrations for connections + intent `connection_id` (see migration impact).
- Adapter factory receives `ConnectionContext` (ids, decrypted secrets in memory only during request).
- Operator onboarding UX for connect/disconnect/rotate — not Paystack-only forms.

## Alternatives considered

| Alternative | Rejected because |
|-------------|------------------|
| Paystack-first checkout, Moniepoint later | Violates mandate; duplicative checkout refactors |
| BOMI platform merchant only | Wrong settlement ownership for independent businesses |
| Per-tenant env vars on Render | Does not scale; leaks ops model |

## Approval

| Approver | ADP-01–08 | Date |
|----------|-----------|------|
| Owner | ☐ | |
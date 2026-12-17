# Provider contract and adapter boundaries 001

## Neutral domain (unchanged core)

| Concern | Location | Notes |
|---------|----------|-------|
| Intent lifecycle | `payment-types.ts` `paymentIntentTransitionAllowed` | Provider-neutral states |
| Order payment_status | `007` `commerce_apply_payment_provider_event` | Only normalized events change `paid`/`failed` |
| Apply results | `PaymentEventApplyResult` | duplicate_ignored, rejected_amount, etc. |
| HTTP ingress | `commerce-payment-webhook.controller.ts`, `payments.ingestPaymentProviderWebhook` | Provider string param only at edge |

## Adapter interface (current + proposed)

**Existing:** `PaymentProviderAdapter` in `payment-types.ts`:

- `initializePayment`
- `verifyWebhook?` / `normalizeWebhookEvent?`
- `verifyTransaction?`
- `supportsCapability?`

**Proposed extension (non-breaking add):**

```text
PaymentConnectionContext {
  connectionId, businessId, environment, merchantIds, secrets (server-only)
}
PaymentProviderAdapterFactory.create(ctx: PaymentConnectionContext): PaymentProviderAdapter
```

Adapters **must not** read `process.env` for merchant secrets in target architecture (Paystack adapter today uses env — transitional).

## Provider-neutral orchestration (`payments.ts`)

Responsibilities **stay** in orchestration layer:

- Idempotency-Key enforcement
- DB intent creation
- Adapter init skip when `status !== "created"`
- Webhook verify → normalize → apply

**Must not** add `if (provider === 'paystack')` in order fulfilment or checkout UI — only in adapters + capability registry.

## Capability declarations

Dual source of truth (must stay aligned):

1. Runtime: `PaymentProviderRegistration.capabilities` (`payment-provider-registry.ts`)
2. Persisted: `commerce_payment_provider_registry.capabilities` jsonb (`0039`)

Checkout eligibility: compose **registry capability** ∩ **connection verified capabilities** ∩ **storefront enablement** ∩ **order payment method**.

## Contracts per operation

| Operation | Neutral contract | Adapter-specific |
|-----------|------------------|------------------|
| Initialize | amount/currency from order; server `providerReference` | Paystack: HTTP initialize; Moniepoint: client instructions payload |
| Customer action | `clientPayload` only | redirect URL vs POS await |
| Verify | `TransactionVerificationResult.outcome` | Paystack parse verify API; Moniepoint inconclusive until wired |
| Webhook | `NormalizedProviderPaymentEvent` | Signature algorithm, payload shape |
| Refund | `payment-refunds.ts` throws / unsupported | Provider APIs deferred |

## Refunds

Registry marks Paystack `refunds: true` but order `refunded` not applied in `007` apply path — remain **adapter-gated** until OD-REFUND-01.

## Adding a future provider

1. Register row in `commerce_payment_provider_registry` (migration seed).
2. Implement adapter + webhook module.
3. Map capabilities jsonb.
4. Connection onboarding form schema (non-code config).
5. Disposable tests + HTTP webhook tests — **no** changes to `commerce_apply_payment_provider_event` unless new normalized statuses (owner gate).
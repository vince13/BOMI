# SC-PAY — Multi-provider architecture package (owner review)

**Status:** **DESIGN CLOSURE REVISION** — documentation only; no implementation authorized  
**Recorded:** 17 December 2026  
**Closure revision baseline:** `455265d7ce8f2a72e2994063ea5daa80eef36d0d`  
**Owner:** Sign-offs recorded [OWNER-APPROVAL-RECORD-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-APPROVAL-RECORD-001.md); **SC-PAY-INT-01 authorized** (local/disposable)  
**Supersedes:** Paystack-first sequencing in the informal Pre-Paystack Integration Readiness Audit (chat, Dec 2026)  
**Preserves:** WP1–WP7 foundations, disposable evidence, WP7 paused at **Gate A** ([execution run log](BOMI-STOREFRONT-COMMERCE-SC-PAY-WP7-EXECUTION-RUN-LOG-001.md))  
**Mandate:** Business-owned, multi-provider payments; **Moniepoint priority** for provider design (not D Sams app changes)

## Governing requirement

Each **business** must independently select, connect, configure and manage its preferred payment provider(s). BOMI supplies shared payment infrastructure; **merchants own provider relationships and settlement** unless a separate BOMI platform-merchant model is explicitly approved.

## Repository baseline (verified)

| Item | Value |
|------|--------|
| HEAD (at package authoring) | `c2d43c5bca457a9df9f66aa99fd7e7108f1d099f` |
| Latest application payment code | `961991396e88e728a6b5ab88384e8131aaecf785` (WP6 sandbox expiry) |
| Hosted payment schema | `0037`–`0042`, `007_storefront_payments.sql`, `032_storefront_payments_rls.sql` |
| Platform credential resolution today | `payment-env.ts` → process env only (`PAYSTACK_*`, `MONIEPOINT_*`) |
| Configuration granularity today | Per-**storefront** `commerce_storefront_payment_settings` + `commerce_storefront_payment_provider_enablements` (`0039`) |
| Adapter registry | `payment-provider-registry.ts`: `mock`, `moniepoint`, `paystack` |

## Deliverables index

| # | Document | Purpose |
|---|----------|---------|
| 1 | [ARCH-DECISION-PROPOSAL-002](BOMI-STOREFRONT-COMMERCE-SC-PAY-ARCH-DECISION-PROPOSAL-002.md) | Business-owned multi-provider ADP |
| 2 | [MERCHANT-CONNECTION-MODEL-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-MERCHANT-CONNECTION-MODEL-001.md) | Entities, lifecycle, ownership |
| 3 | [CREDENTIAL-SECURITY-DESIGN-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-CREDENTIAL-SECURITY-DESIGN-001.md) | Encryption, rotation, access |
| 4 | [PROVIDER-CONTRACT-AND-ADAPTER-BOUNDARIES-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-CONTRACT-AND-ADAPTER-BOUNDARIES-001.md) | Neutral contract vs adapters |
| 5 | [PROVIDER-CAPABILITY-MATRIX-002](BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-CAPABILITY-MATRIX-002.md) | Capability-aware checkout |
| 6 | [PROVIDER-GAP-ASSESSMENT-002](BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-GAP-ASSESSMENT-002.md) | Paystack, Moniepoint, future |
| 7 | [OD-PAY-01-PROPOSAL-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OD-PAY-01-PROPOSAL-001.md) | Payment vs fulfilment policy |
| 8 | [AUDIT-FINDINGS-REGISTER-002](BOMI-STOREFRONT-COMMERCE-SC-PAY-AUDIT-FINDINGS-REGISTER-002.md) | Revised PAY-AUDIT-* |
| 9 | [INT-01-SCOPE-REVISION-002](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-01-SCOPE-REVISION-002.md) | Provider-neutral checkout package |
| 10 | [ROADMAP-MULTI-PROVIDER-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-ROADMAP-MULTI-PROVIDER-001.md) | Sequencing and blockers |
| 11 | [MIGRATION-IMPACT-ASSESSMENT-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-MIGRATION-IMPACT-ASSESSMENT-001.md) | Schema 0043–0049, RLS, cutover |
| 12 | [OWNER-DECISION-REGISTER-ARCH-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-DECISION-REGISTER-ARCH-001.md) | ACCEPTED vs SIGN-OFF |
| 14 | [OWNER-SIGNOFF-PACK-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-SIGNOFF-PACK-001.md) | Decision-ready sign-off before INT-01 |
| 13 | [WEBHOOK-ROUTING-DESIGN-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-WEBHOOK-ROUTING-DESIGN-001.md) | Reference-based connection resolution |

## What we keep (do not rebuild)

- Intent + provider-event state machine and transitions (`payment-types.ts`, `007`).
- `commerce_apply_payment_provider_event` amount/currency enforcement and order `paid` path.
- Webhook role `bomi_payment_webhook` + `PaymentWebhookRequestRunner` (`0041`).
- Paystack v1 signature + sandbox guards (`paystack-webhook-signature.ts`, `paystack-sandbox-guard.ts`).
- Moniepoint fail-closed webhooks (`moniepoint-webhook-security.ts`).
- Disposable suites: WP1 37/37, WP2 webhook 4/4, HTTP 10/10 (WP6.1).

## What must change (architecture)

- Resolve credentials **per business connection**, not global `PAYSTACK_SECRET_KEY` for production multi-tenant use.
- Separate **merchant connection** from **storefront enablement** and **checkout method** selection.
- Customer checkout and operator UX **provider-neutral first**; Paystack WP7 sandbox remains a **narrow platform-credential exception** until connections ship.
- OD-PAY-01 fulfilment gates **per order payment method**, not global provider toggle.

## Design closure (revision 002.1)

- Payment methods include `pos_prepaid`; COD business-default-off; intent failure ≠ order failure; late success → review case; degraded blocks init only.
- Webhook routing: intent `provider_reference` → `connection_id` → secret (see webhook design doc).
- Migrations 0043–0049 specified in migration assessment (not applied).

## Stop condition

SC-PAY-INT-01 implementation completes with **completion report** — then stop before hosted activation or external provider activity. WP7 Gate A unchanged.
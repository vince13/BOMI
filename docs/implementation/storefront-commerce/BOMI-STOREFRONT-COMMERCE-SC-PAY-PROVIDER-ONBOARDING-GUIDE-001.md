# SC-PAY — Provider onboarding guide (operators)

**Status:** Readiness documentation only — no credentials or dashboards configured in WP4.

## Moniepoint (first)

| Step | Owner | BOMI |
|------|-------|------|
| Merchant account and POS product approval | Merchant + Moniepoint | — |
| ERP integration on terminals | Merchant dashboard | Documented in matrix |
| API key (POS Apps Developer) | Merchant | Store on Render only after activation auth |
| Webhook subscription URL | Merchant → `POST /api/v1/commerce/webhooks/payments/moniepoint` | Route exists (WP2) |
| Subscription secret | Merchant copies once | `MONIEPOINT_WEBHOOK_SECRET` — **verification fail-closed until Moniepoint confirms signature contract** |
| Clarify signature header + algorithm | **Provider support** | See matrix §7 checklist |
| Sandbox / test terminal | Provider | Not verified in WP4 |

## Paystack (second)

| Step | Owner | BOMI |
|------|-------|------|
| Business verification | Merchant + Paystack | — |
| Secret key (test/live) | Merchant | `PAYSTACK_SECRET_KEY` |
| Webhook signing secret `whsec_` | Merchant dashboard | `PAYSTACK_WEBHOOK_SIGNING_SECRET` |
| Legacy secret key webhooks | Optional during migration | `x-paystack-signature` until `Paystack-Signature` on all events |
| Webhook URL | Dashboard | `.../webhooks/payments/paystack` |
| Enable outbound only after hosted auth | Owner | `PAYMENT_ADAPTERS_OUTBOUND_ENABLED=1` |

## Credential rotation

1. Add new secret in provider dashboard.  
2. For Paystack `whsec_`, comma-separate old and new secrets in `PAYSTACK_WEBHOOK_SIGNING_SECRET` during overlap.  
3. Deploy Render env; confirm webhooks 200.  
4. Revoke old secret at provider.

## Disablement / rollback

1. Set `PAYMENT_ADAPTERS_OUTBOUND_ENABLED=0`.  
2. Disable provider in storefront payment settings (operator API).  
3. Remove webhook subscriptions at provider.  
4. Revoke API keys.  
5. Hosted DB rollback not required for WP4 (no migrations).
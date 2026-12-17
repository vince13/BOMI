# Owner authorization proposal — Paystack sandbox on BOMI staging

Each item is **independently approvable**. WP5 does not execute these actions.

## A. Paystack test credentials

- **Approve obtaining** `sk_test_…` and `whsec_…` from Paystack dashboard (test mode).  
- **Decline** live keys (`sk_live_`).

## B. Render environment (staging API only)

| Change | Approve? |
|--------|----------|
| `PAYSTACK_SECRET_KEY` = test secret | ☐ |
| `PAYSTACK_WEBHOOK_SIGNING_SECRET` = whsec | ☐ |
| `PAYMENT_ADAPTERS_OUTBOUND_ENABLED=1` | ☐ |
| `PAYSTACK_SANDBOX_MODE=1` | ☐ |
| `PAYSTACK_SANDBOX_RUN_ID=<chosen id>` | ☐ |
| `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED=1` (time-boxed) | ☐ |
| `PAYMENT_WEBHOOK_MOCK_MODE` unset/0 | ☐ |

## C. Deploy

- **Commit:** record SHA at approval time (WP5+ on `main`).  
- **Service:** existing BOMI Render API staging only.  
- **Vercel:** ☐ Not required (default) / ☐ Required for checkout URL test — justify.

## D. Paystack dashboard

- Register webhook URL: `https://<staging-host>/api/v1/commerce/webhooks/payments/paystack`  
- Send test ping; confirm `Paystack-Signature`.

## E. Sandbox transaction scope

- Synthetic orders only (no production customer data).  
- Single or small NGN test amounts.  
- **Refunds:** ☐ Include ☐ Exclude pending Paystack test confirmation.

## F. Backup and rollback

- ☐ Supabase backup before first sandbox payment.  
- Rollback: disable flags, redeploy prior SHA, disable Paystack enablement on fixture storefront.

## G. Window and cleanup

- Proposed duration: _____ hours.  
- Cleanup: revoke execution flag, outbound off, rotate/remove test secrets, document evidence path.

## H. Costs

- Paystack test: typically none; confirm with merchant account.  
- Render/Supabase: existing staging footprint.

## I. Security controls

- `sk_live_` rejected by code.  
- Network requires sandbox mode + run id + execution authorization.  
- Webhook fail-closed without secrets.  
- No secrets in repo or docs.

**Bundling live payments or Moniepoint into this approval is explicitly out of scope.**
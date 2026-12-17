# SC-PAY — Hosted activation package (owner approval)

**Purpose:** Separate gate from WP4 local completion. **No secrets below.**

## 1. Code baseline

Deploy commit: WP4 final SHA on `main` (record at activation time). Scope: `apps/server` payment modules only unless WP4 notes otherwise.

## 2. Environment variables (Render API)

| Name | Purpose |
|------|---------|
| `PAYMENT_ADAPTERS_OUTBOUND_ENABLED` | `1` to allow Paystack HTTP (after keys present) |
| `PAYSTACK_SECRET_KEY` | Outbound + legacy webhook |
| `PAYSTACK_WEBHOOK_SIGNING_SECRET` | `Paystack-Signature` (`whsec_`) |
| `PAYSTACK_WEBHOOK_SECRET` | Optional legacy override |
| `MONIEPOINT_WEBHOOK_SECRET` | Subscription secret (verification blocked until POS contract confirmed) |
| `PAYMENT_WEBHOOK_MOCK_MODE` | **Must be `0` or unset** on public staging/production |

## 3. Credentials (obtain from providers)

- Paystack: Developers → API keys + Webhook signing secret.  
- Moniepoint POS: POS Apps Developer → Webhooks → subscription secret + API key (for future outbound).

## 4. Webhook endpoints

- `https://<bomi-api>/api/v1/commerce/webhooks/payments/paystack`  
- `https://<bomi-api>/api/v1/commerce/webhooks/payments/moniepoint`

## 5. Database

No WP4 migrations. Existing `0037`–`0042` on staging.

## 6. Backup and rollback

- Supabase backup before any future payment migration.  
- Rollback: redeploy prior commit; disable outbound flag; disable provider enablements.

## 7. Deployment sequence

1. Owner approves this package.  
2. Install secrets on Render (not in git).  
3. Deploy API at WP4+ commit.  
4. Configure Paystack webhooks; confirm `Paystack-Signature` on test event.  
5. Hold Moniepoint live webhooks until signature contract confirmed with Moniepoint.  
6. Run `pnpm test:hosted-sc-pay-wp2-staging` (extend with outbound probes only when authorised).

## 8. Post-deploy verification

- Operator payment settings read/configure.  
- Storefront signed intent create (mock or live provider per enablement).  
- Paystack test `charge.success` webhook (sandbox).  
- Verify intent → order `paid` via DB function only.

## 9. Sandbox test plan

- Paystack: initialize → pay in test checkout → webhook + verify API.  
- Moniepoint: **blocked** pending signature + sandbox evidence.

## 10. Live activation conditions

- Paystack: dual signature verified in staging; reconciliation spot-checks.  
- Moniepoint: official POS webhook verification implemented and tested.  
- Owner sign-off on hosted activation package.

## 11. Risks

- Moniepoint webhooks remain fail-closed if secret installed without algorithm confirmation.  
- Paystack migration from legacy-only to `whsec_` must complete before secret key deletion (Paystack docs).  
- Outbound enablement without keys causes fail-closed errors (by design).
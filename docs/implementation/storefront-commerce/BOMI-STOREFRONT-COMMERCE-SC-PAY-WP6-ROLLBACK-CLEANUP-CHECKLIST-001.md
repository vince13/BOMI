# Paystack sandbox — rollback and cleanup checklist

Use at end of window or on failure. **No full DB restore** unless separately approved.

- [ ] Set `PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT` to past time **or** remove `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED`  
- [ ] Set `PAYMENT_ADAPTERS_OUTBOUND_ENABLED=0`  
- [ ] Set `PAYSTACK_SANDBOX_MODE=0` (optional hygiene)  
- [ ] Remove `PAYSTACK_SECRET_KEY` and `PAYSTACK_WEBHOOK_SIGNING_SECRET` from Render staging  
- [ ] Revoke or rotate test secrets in Paystack test dashboard  
- [ ] Disable Paystack on fixture staging storefront (operator API)  
- [ ] Redeploy prior Render SHA if behavioral rollback needed  
- [ ] Run `test:hosted-sc-pay-wp2-staging` (non-destructive) and record outcome  
- [ ] Archive evidence (intent refs, event IDs) with secrets redacted  
- [ ] Confirm `PAYMENT_WEBHOOK_MOCK_MODE` remains off for staging
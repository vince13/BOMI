# Controlled Paystack sandbox — staging execution plan

**Status:** PREPARED — **not authorized to execute** by WP5 mandate.  
**Provider:** Paystack test mode only.

| Step | Action | Expected | Failure |
|------|--------|----------|---------|
| 1 | Owner approves authorization proposal | Signed go/no-go | Stop |
| 2 | Supabase backup snapshot | Backup id recorded | Stop |
| 3 | Install `sk_test_`, `whsec_` on Render | No secrets in logs | Stop |
| 4 | Set sandbox env flags + `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED=1` + `RUN_ID` | Precheck ok | Stop |
| 5 | Deploy WP5+ commit to staging API | Health 200 | Rollback deploy |
| 6 | Register Paystack test webhook URL | Ping 200 + signature verified | Fix URL/TLS |
| 7 | Create **synthetic** staging order (fixture storefront) | Order pending | Fix seed |
| 8 | Storefront signed intent + Idempotency-Key | Intent `created`→`requires_action`, test `authorization_url` | Check outbound gates |
| 9 | Complete payment with Paystack test instrument | Paystack success | Abort test |
| 10 | Webhook `charge.success` | 200, signature ok | 401 fail-closed |
| 11 | DB intent `succeeded`, order paid | SQL evidence | Reconcile via verify |
| 12 | Replay same webhook | `duplicate_ignored` | Investigate idempotency |
| 13 | Tamper webhook body | 401 | Must reject |
| 14 | Verify API cross-check | Matches intent amount/currency | `payment_state_conflict` |
| 15 | Wrong amount webhook | Rejected | Must not mark paid |
| 16 | Optional refund test | Per Paystack test support | Document outcome |
| 17 | Remove execution auth flag, outbound off | Network blocked | — |
| 18 | Revoke/rotate test secrets (owner) | — | — |
| 19 | Run `test:hosted-sc-pay-wp2-staging` + disposable regressions | Pass | Fix before sign-off |

**Vercel:** Not required unless storefront BFF checkout URL test is in scope (default **no**).
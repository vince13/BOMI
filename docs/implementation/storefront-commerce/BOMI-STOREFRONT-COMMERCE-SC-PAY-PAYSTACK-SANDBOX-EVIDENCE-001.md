# Paystack sandbox — evidence capture plan

Store artifacts outside git (owner-approved secure location). **Never** include secret values.

## Required artifacts

| # | Artifact | Contents (sanitized) |
|---|----------|----------------------|
| 1 | Owner authorization record | Date, approver, which decision #s approved, deploy SHA |
| 2 | Commit + deploy | `main` SHA, Render deploy ID, timestamp |
| 3 | Backup verification | Supabase backup label/path, timestamp, size, restore-readiness check outcome |
| 4 | Environment snapshot | Flag names and **non-secret** values only (`SANDBOX_MODE=1`, `RUN_ID=…`, `EXPIRES_AT=…`, outbound on/off) |
| 5 | Webhook registration | Screenshot or dashboard export with URL visible; **redact** secrets |
| 6 | Transactions | ≤2 Paystack references, amounts (kobo), currency, timestamps |
| 7 | BOMI payment state | Intent IDs, `provider_reference`, status transitions, `commerce_payment_provider_events` apply results |
| 8 | Signature verification | Ping + `charge.success`: pass/fail, event id; no raw `whsec_` |
| 9 | Duplicate / replay | Second delivery of same event → `duplicate_ignored` or equivalent |
| 10 | Order reconciliation | Order id, `payment_status` before/after, match to Paystack verify |
| 11 | Disabled state | After cleanup: outbound off, secrets removed, flags documented |
| 12 | Window timing | `STARTED_AT`, `EXPIRES_AT`, actual stop time |

## Prohibited in evidence

`sk_test_*`, `sk_live_*`, `whsec_*`, full webhook signing headers, Authorization headers, customer PII, production order IDs.
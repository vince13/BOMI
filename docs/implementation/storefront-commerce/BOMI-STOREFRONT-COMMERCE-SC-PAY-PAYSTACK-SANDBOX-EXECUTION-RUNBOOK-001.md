# Paystack sandbox — execution runbook (staging)

**Do not perform these steps until the owner has explicitly approved all items in §Owner decisions required of `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-AUTHORIZATION-PROPOSAL-001.md`.**

**Current pause (17 Dec 2026):** Deploy and fail-closed checks are **done** — see `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP7-EXECUTION-RUN-LOG-001.md`. Resume at **Gate A** (Render test secrets + `secrets ready`); do not repeat deploy verification unless a new deploy occurs. Backup (step 4) requires **Gate B**; opening the window and transactions require **Gate C**.

**Stop immediately** on unexpected behavior: disable outbound (`PAYMENT_ADAPTERS_OUTBOUND_ENABLED=0`, set `EXPIRES_AT` to past), report failure. Do not expand into live/production systems.

| Step | Action | Success criterion | Failure |
|------|--------|-------------------|---------|
| 1 | Obtain Paystack **test** `sk_test_` and `whsec_` (dashboard test mode) | Credentials held outside git | Abort — no live keys |
| 2 | Confirm Paystack dashboard is **test** mode | UI/test key prefix | Abort if live |
| 3 | Confirm Render staging service + record approved **commit SHA** on `main` | SHA matches owner approval | Do not deploy wrong SHA |
| 4 | Fresh **Supabase staging backup**; verify readable | Backup id, timestamp, size logged | Do not proceed to txn 1 without backup |
| 5 | Install test secrets on Render staging API only | Vars set; not in logs/repo | Abort if wrong service |
| 6 | Set `RUN_ID`, `STARTED_AT`, `EXPIRES_AT` (≤2h), sandbox flags, `EXECUTION_AUTHORIZED=1`, outbound=1, mock webhook off | `pnpm test:sc-pay-wp5-paystack-sandbox-harness` precheck passes on operator machine with same env names (values local only) | Abort if precheck fails |
| 7 | Deploy approved commit to Render staging API | Deploy succeeds; health endpoint 200 | Rollback deploy |
| 8 | Verify **fail-closed** before payments: outbound off OR expired → init must not hit Paystack; webhooks without signature → 401 | Documented rejection | Fix before enabling window |
| 9 | Register test webhook: `https://bomi-gtxf.onrender.com/api/v1/commerce/webhooks/payments/paystack` | URL saved in test dashboard | Fix URL/TLS |
| 10 | Send Paystack test ping; confirm **200** + signature verified in logs (no secrets in logs) | Ping ok | Fix `whsec_`/handler |
| 11 | Execute **≤2** synthetic checkouts, **NGN 100** target (10000 kobo), fixture orders only | Paystack test payment succeeds | Stop at 2; no retries with new references |
| 12 | Verify init, verify API, webhooks, idempotency, order `payment_status` | Intent succeeded; order paid; events applied | Reconcile; do not guess success from redirect |
| 13 | Capture evidence per evidence doc (sanitized) | Checklist complete | — |
| 14 | Disable outbound; set `EXPIRES_AT` past or remove execution auth | Network blocked | — |
| 15 | Remove/rotate test secrets on Render + Paystack | Secrets gone from Render | — |
| 16 | Confirm staging fail-closed: outbound off, mock off, Paystack disabled on fixture storefront if required | Final state logged | — |

**Related:** `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP6-ROLLBACK-CLEANUP-CHECKLIST-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-INIT-IDEMPOTENCY-RUNBOOK-001.md`.
# SC-PAY WP6 — Technical preflight report

**Date:** 17 December 2026  
**Code baseline reviewed:** `6fc940f6a82c655b2d358180c873eea25a12e1a1` (+ WP6 expiry enforcement in follow-up commit)  
**Method:** Source inspection + mock-only Jest/disposable tests. **No Paystack network.**

| # | Control | Result | Evidence |
|---|---------|--------|----------|
| 1 | `sk_live_` rejected for outbound | **PASS** | `paystack-sandbox-guard.ts` + `paystack-sandbox-guard.spec.ts` |
| 2 | Only `api.paystack.co` HTTPS | **PASS** | `assertPaystackUrlAllowed` |
| 3 | Sandbox mode + run ID + execution auth required | **PASS** | `assertPaystackNetworkOutboundAllowed` |
| 4 | **Authorization expiry enforced** | **PASS (WP6)** | `PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT`; expired → throw |
| 5 | Outbound disabled by default | **PASS** | `PAYMENT_ADAPTERS_OUTBOUND_ENABLED !== "1"` |
| 6 | Mock webhook mode staging config | **DOC** | Operator must set `PAYMENT_WEBHOOK_MOCK_MODE` off on Render; code allows mock only with explicit header + env |
| 7 | Missing webhook secrets fail-closed | **PASS** | WP2/WP4 adapter + security specs |
| 8 | v1 signature uses raw body | **PASS** | `verifyPaystackSignatureV1` Buffer from raw body |
| 9 | No downgrade on invalid v1 | **PASS** | `verifyPaystackWebhook` returns false if v1 present but invalid |
| 10 | Duplicate webhooks idempotent | **PASS** | WP1 disposable `duplicate_ignored` |
| 11 | No duplicate Paystack init | **PASS** | `payments.ts` skips adapter when `status !== "created"` |
| 12 | No real HTTP in local tests | **PASS** | Mock client override; network guard without override |

## Owner / external verification still required

- Paystack test ping and signature on **hosted** staging after secrets installed.  
- Supabase backup creation and verification.  
- Paystack test-mode fee/charge confirmation on merchant account.  
- Fixture storefront Paystack enablement on staging DB (operator action).
# Owner authorization — bounded Paystack sandbox on BOMI staging

**Package version:** WP7 (17 December 2026)  
**Technical readiness baseline:** WP6 `9619913…`, WP6.1 disposable gate `5d28b13…`  
**Deploy-at-approval SHA:** record exact `main` HEAD when owner signs (current preparation: `e626f3e8a7ae7936704ab5d9df70cf1c1437f8d6`)  

**This document is a proposal only.** Empty ☐ boxes mean **no decision has been made**. Merging code, completing WP7 preparation, or reviewing this file does **not** authorize execution.

**WP7 execution (live):** Owner approved the six decision categories in project conversation (17 December 2026). **Current posture:** paused at **Gate A** — authoritative state, Gates A/B/C, and resumption in `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP7-EXECUTION-RUN-LOG-001.md`. The six-part approval does **not** authorize Supabase backup (§F) or transactions until Gates B and C are explicitly satisfied.

---

## Owner decisions required (approve each independently)

| # | Decision | Owner |
|---|----------|-------|
| 1 | Permission to **obtain** Paystack **test-mode** credentials (`sk_test_`, `whsec_`) for BOMI staging | ☐ Approve ☐ Decline |
| 2 | Permission to **install** those test secrets on the **existing Render staging API** only | ☐ Approve ☐ Decline |
| 3 | Permission to **deploy** the owner-approved `main` commit SHA to Render staging API | ☐ Approve ☐ Decline |
| 4 | Permission to **register** the Paystack **test** webhook at the URL in §D | ☐ Approve ☐ Decline |
| 5 | Permission to execute **no more than two** synthetic test checkouts (NGN **100** target each) | ☐ Approve ☐ Decline |
| 6 | Confirmation that the **execution window is two hours maximum** (`EXPIRES_AT` − `STARTED_AT` ≤ 7200s) | ☐ Confirm |

**Execution runbook (after all required approvals):** `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-EXECUTION-RUNBOOK-001.md`

---

## Fixed exclusions (not part of this authorization)

| Excluded | |
|----------|--|
| Live credentials (`sk_live_`) and live transactions | Fixed |
| Moniepoint activation | Fixed |
| Refunds and transfers | Fixed |
| Vercel deployment | Fixed |
| Production customer data | Fixed |
| Production deployment | Fixed |
| Hosted Supabase migrations or SQL | Fixed |
| New paid infrastructure or subscriptions | Fixed |
| Full database restore without separate approval | Fixed |

---

## Summary questions (for owner record)

| Question | Owner decision |
|----------|----------------|
| Proceed with bounded Paystack **test-mode** sandbox on BOMI staging? | ☐ Approve ☐ Decline |
| **Exclude refunds** from this run? | ☐ Confirm excluded |

---

## A. Credentials (Paystack test mode only)

**Approve** the owner/operator to obtain and hold (outside git):

1. **Test secret key** — prefix `sk_test_` only (`PAYSTACK_SECRET_KEY`).  
2. **Test webhook signing secret** — prefix `whsec_` only (`PAYSTACK_WEBHOOK_SIGNING_SECRET`). Separate from the API secret key.

**Explicitly reject:**

- Any `sk_live_` key on staging for this exercise.  
- Storing secrets in git, docs, chat, screenshots or test reports.  
- Installing secrets on Render **until** this package is approved and the execution window is opened.

Installation target: **Render staging API service only** (existing `bomi-gtxf` deployment).

---

## B. Render environment variables (staging API)

Set only on the **staging** API service. Purpose and enforcement:

| Variable | Value (at execution) | Purpose | Enforced in code |
|----------|----------------------|---------|------------------|
| `PAYSTACK_SECRET_KEY` | `sk_test_…` from dashboard | Initialize + verify + legacy webhook fallback | Rejects `sk_live_`; rejects non-`sk_test_` for outbound |
| `PAYSTACK_WEBHOOK_SIGNING_SECRET` | `whsec_…` from dashboard | `Paystack-Signature` verification | Fail-closed if missing when v1 header present |
| `PAYMENT_ADAPTERS_OUTBOUND_ENABLED` | `1` during window only | Master outbound switch | Default off (`≠1` → simulated init) |
| `PAYSTACK_SANDBOX_MODE` | `1` during window only | Sandbox-only outbound gate | Required for network I/O |
| `PAYSTACK_SANDBOX_RUN_ID` | e.g. `sandbox_20261217_a` (8–64 chars) | Correlate logs/evidence | Required for network I/O |
| `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED` | `1` during window only | Owner execution latch | Required for network I/O |
| `PAYSTACK_SANDBOX_EXECUTION_STARTED_AT` | Unix seconds at window open | Audit / max window check | Optional; if set with expiry, span ≤ **7200s** |
| `PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT` | Unix seconds **≤ 2h after start** | **Hard stop** for outbound | **Required** when authorized; expired → outbound blocked |
| `PAYMENT_WEBHOOK_MOCK_MODE` | **unset or `0`** | Staging must verify real signatures | Mock only for disposable tests |

**Time bounding:** Outbound Paystack HTTP fails closed after `PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT` even if `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED` remains `1`. Owner must set expiry at window open (max **2 hours**).

**Host:** Only `https://api.paystack.co` — other hosts rejected.

| Render change | Approve? |
|---------------|----------|
| Install test secrets (A) | ☐ |
| Set sandbox flags + expiry (B) | ☐ |
| Keep `PAYMENT_WEBHOOK_MOCK_MODE` off | ☐ |

---

## C. Deployment scope

| Item | Decision |
|------|----------|
| Service | Render **staging API only** (`bomi-gtxf.onrender.com`) |
| Commit | Deploy approved SHA from `main` (record in run log) |
| Vercel | **Not required** — no Vercel deploy for this sandbox |
| Supabase | **No** migrations or SQL |
| Production | **No** |

---

## D. Paystack dashboard (test mode)

**Webhook URL (exact):**

`https://bomi-gtxf.onrender.com/api/v1/commerce/webhooks/payments/paystack`

**Mode:** Paystack **test** dashboard only.

**Minimum event subscriptions** (payment path):

- `charge.success` (required)  
- `charge.failed` (recommended for negative-path evidence)

**Signature:** Verify `Paystack-Signature` using `whsec_` over **`t + "." + raw request body`**. Invalid v1 signatures **must not** fall back to legacy `x-paystack-signature` when the v1 header is present (implemented in BOMI).

**Post-registration:** Send Paystack test ping; confirm HTTP **200** and signature validation in API logs (no secret values in logs).

| Dashboard action | Approve? |
|------------------|----------|
| Register test webhook URL above | ☐ |
| Subscribe to minimum events | ☐ |
| Send test ping | ☐ |

---

## E. Transaction limits

| Limit | Value |
|-------|--------|
| Max checkouts | **2** synthetic staging transactions |
| Amount target | **NGN 100** (10000 kobo) each, adjust only if Paystack test mode requires |
| Data | Staging fixture storefront/orders only — **no** production customers or PII |
| Transfers | **Excluded** |
| Refunds | **Excluded** from this authorization |
| Reconciliation | Paystack dashboard/reference ↔ BOMI `commerce_payment_intents`, `commerce_payment_provider_events`, order `payment_status` |

---

## F. Backup and rollback

**Before first sandbox payment** (owner/operator on hosted Supabase — **separate approval to execute**):

- Take a **fresh staging backup**.  
- Record: path/label, timestamp, size, verification outcome in the run log.

**Rollback without full DB restore** (default):

1. Set `PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT` to past (or remove authorization flags).  
2. Set `PAYMENT_ADAPTERS_OUTBOUND_ENABLED=0`.  
3. Disable Paystack provider enablement on the **fixture** staging storefront.  
4. Redeploy previous Render SHA if needed.  
5. Revoke/rotate Paystack test secrets in dashboard + remove from Render.

**Full database restore:** requires **separate** owner approval — not part of this package.

| Prerequisite | Approve? |
|--------------|----------|
| Fresh Supabase staging backup before txn 1 | ☐ |

---

## G. Execution window and cleanup (max 2 hours)

1. Owner sets `STARTED_AT`, `EXPIRES_AT` (≤ 7200s later), `RUN_ID`, secrets, flags.  
2. Deploy if needed; register webhook; run ≤2 test payments.  
3. Capture evidence (references, intent IDs, webhook apply results — no secrets).  
4. **At or before expiry:** outbound automatically blocked by code.  
5. **Cleanup:** unset/remove test secrets on Render; set outbound/sandbox flags off; disable Paystack on fixture storefront; record final disabled state.

---

## H. Costs

- **Paystack test mode:** fees/charges — **confirm against merchant account** before execution.  
- **Render/Supabase:** existing staging footprint only.  
- **No** new paid infrastructure without separate owner approval.

---

## I. Technical controls (preflight — WP6 / WP6.1)

Verified locally (`BOMI-STOREFRONT-COMMERCE-SC-PAY-WP6-TECHNICAL-PREFLIGHT-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP7-PRE-EXECUTION-CHECKLIST-001.md`):

Disposable regressions WP6.1: **37/37**, **4/4**, **10/10** (`BOMI-STOREFRONT-COMMERCE-SC-PAY-WP6-TEST-REPORT-001.md`).

- `sk_live_` blocked for sandbox outbound  
- Host allowlist `api.paystack.co`  
- Sandbox mode + run ID + authorized flag + **non-expired expiry** required for network  
- Outbound off by default  
- Webhook fail-closed without secrets  
- No v1→legacy downgrade on failed v1  
- Idempotent webhook + no duplicate Paystack init for non-`created` intents  

---

## J. Explicitly out of scope

Live payments, `sk_live_`, Moniepoint, Vercel deploy, refunds in this run, production changes, and interpreting this document as execution approval.

**After explicit owner approval:** execute only per `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-EXECUTION-RUNBOOK-001.md`; capture evidence per `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-EVIDENCE-001.md`.
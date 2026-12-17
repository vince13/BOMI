# SC-PAY WP7 — Paystack sandbox execution run log

**Status:** **PAUSED AT GATE A** (17 December 2026) — documentation reconciled; no external payment activity.  
**Authoritative record:** This file supersedes informal chat status for WP7 execution posture.  
**Run ID (reserved):** `sandbox_20261217_wp7exec`  
**Approved WP7 commit (deployed):** `0418eb9937b7b506b43a6c10f458c41743a324ae`

---

## Verified execution state (reconciled)

| Item | Authoritative status |
|------|----------------------|
| Approved WP7 commit | `0418eb9937b7b506b43a6c10f458c41743a324ae` |
| Render deployment | `dep-dci3fkd2ku5c73eqnh0g` (live) |
| Render service ID | `srv-dcbdslflk1mc73d6v2qg` |
| Staging API | `https://bomi-gtxf.onrender.com` |
| Health check | HTTP **200** (`GET /health`) |
| Unsigned Paystack webhook | HTTP **401** (fail-closed) |
| Paystack test credentials on Render | **Not installed** (`PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SIGNING_SECRET` absent) |
| Paystack webhook registration | **Pending** (after Gate A) |
| Supabase staging backup | **Not authorized**; **not taken** |
| Sandbox execution window | **Not opened** (no `PAYSTACK_SANDBOX_EXECUTION_*` start/expiry; `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED` not set) |
| Sandbox transactions | **None** |
| Vercel / production | **Untouched** |
| Agent/provider external payment requests | **None performed** |
| Paystack secrets obtained or installed by agent | **No** |

**Webhook endpoint (test dashboard, when registered):**  
`https://bomi-gtxf.onrender.com/api/v1/commerce/webhooks/payments/paystack`

---

## Owner authorization — scope vs gates

### Previously approved (project conversation, 17 Dec 2026)

Owner explicitly approved the **six WP7 decision categories** in the authorization proposal (obtain test credentials; install on Render staging; deploy approved commit; register test webhook; ≤2 synthetic NGN 100 transactions; two-hour max window).

That approval is **not** permission to take a Supabase backup without Gate B, and **not** permission to open the execution window or run transactions without Gate C (after Gates A and B).

### Completed (no repeat required on resume unless deploy changes)

| Action | Evidence |
|--------|----------|
| Approved commit deployed to Render staging | Deploy `dep-dci3fkd2ku5c73eqnh0g`, finished 2026-12-17T19:29:24Z |
| Deployment health verified | `/health` → 200 (last non-destructive check in execution thread) |
| Fail-closed unsigned webhook verified | `POST …/paystack` without signature → 401 |

### Outstanding owner gates

| Gate | Requirement | Status |
|------|-------------|--------|
| **A** | Owner manually installs `PAYSTACK_SECRET_KEY` and `PAYSTACK_WEBHOOK_SIGNING_SECRET` on Render staging (test mode only), then confirms **`secrets ready`** in chat **without secret values** | **Open** |
| **B** | Separate explicit owner approval for **one** fresh Supabase staging backup before transaction 1 | **Open** |
| **C** | Separate explicit owner confirmation to **open** the two-hour sandbox window (flags + expiry + `sandbox_20261217_wp7exec`) and authorize bounded transactions | **Open** |

---

## Gate A — manual credential install (owner only)

**Where:** [Render → BOMI staging → Environment](https://dashboard.render.com/web/srv-dcbdslflk1mc73d6v2qg/env) (`srv-dcbdslflk1mc73d6v2qg`).

**Install (test mode only):**

| Variable | Constraint |
|----------|------------|
| `PAYSTACK_SECRET_KEY` | Prefix `sk_test_` only — reject `sk_live_` |
| `PAYSTACK_WEBHOOK_SIGNING_SECRET` | Prefix `whsec_` only; separate from API key |

**While paused at Gate A, do not set:**

- `PAYMENT_ADAPTERS_OUTBOUND_ENABLED=1`
- `PAYSTACK_SANDBOX_MODE=1`
- `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED=1`
- `PAYSTACK_SANDBOX_EXECUTION_STARTED_AT` / `PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT`

Keep `PAYMENT_WEBHOOK_MOCK_MODE` unset or `0`. Never commit secrets to git, docs, or chat.

After save, Render may redeploy; re-verify `/health` only (no need to re-verify full WP6 disposable suite unless code changes).

---

## Resumption procedure (after owner actions)

1. **Gate A satisfied:** Owner replies `secrets ready`. Agent verifies key **names** on Render (not values), `/health`, and fail-closed webhook behavior. Register Paystack **test** webhook at the URL above; ping and signature checks per runbook — **still without** opening Gate C unless owner confirms readiness.
2. **Gate B satisfied:** Owner approves backup in chat. Operator takes and verifies one fresh Supabase staging backup; record sanitized evidence per `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-EVIDENCE-001.md`.
3. **Gate C satisfied:** Owner confirms readiness to open window. Set sandbox flags on Render only: `PAYSTACK_SANDBOX_RUN_ID=sandbox_20261217_wp7exec`, `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED=1`, `PAYSTACK_SANDBOX_MODE=1`, `PAYMENT_ADAPTERS_OUTBOUND_ENABLED=1`, `STARTED_AT` + `EXPIRES_AT` (span ≤ **7200s**). Execute ≤2 NGN 100 synthetic transactions; reconciliation; cleanup per runbook and rollback checklist.

**Do not infer Gate B or C from silence or from the original six-part approval.**

---

## Window env reference (Gate C only)

Non-secret flags (Gate C):

- `PAYSTACK_SANDBOX_RUN_ID` → `sandbox_20261217_wp7exec`
- `PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED` → `1` (window only)
- `PAYSTACK_SANDBOX_MODE` → `1`
- `PAYMENT_ADAPTERS_OUTBOUND_ENABLED` → `1`
- `PAYSTACK_SANDBOX_EXECUTION_STARTED_AT` → unix at open
- `PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT` → started + ≤7200s

---

## Timeline (UTC)

| Event | Timestamp |
|-------|-----------|
| WP7 execution package on `main` | 2026-12-17 (commits through `0418eb9`) |
| Owner approved six WP7 decision categories | 2026-12-17 (project conversation) |
| Deploy `dep-dci3fkd2ku5c73eqnh0g` live | 2026-12-17T19:29:24Z |
| Execution paused at Gate A | 2026-12-17 (owner acknowledgment) |
| Governance/evidence reconciliation (this revision) | 2026-12-17 |
| Authorized outbound window opened | *pending Gate C* |
| Cleanup / final fail-closed | *pending* |

---

## Stage log (historical + pending)

| Stage | Outcome |
|-------|---------|
| Repository / WP6.1 technical baseline | Complete (prior reports; no change required while commit unchanged) |
| Deploy staging API | **Complete** |
| Fail-closed pre-window probes | **Complete** |
| Paystack credentials on Render | **Pending — Gate A** |
| Webhook registration + signed verification | **Pending** |
| Supabase backup | **Pending — Gate B** |
| Sandbox window + ≤2 transactions | **Pending — Gate C** |
| Evidence capture + cleanup | **Pending** |

---

## Related documents

| Document | Role |
|----------|------|
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-AUTHORIZATION-PROPOSAL-001.md` | Original owner decision package (§F backup checkbox separate from six decisions) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-EXECUTION-RUNBOOK-001.md` | Post-gate operational steps |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-EVIDENCE-001.md` | Evidence artifacts |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP7-PRE-EXECUTION-CHECKLIST-001.md` | Technical controls (code at `5d28b13` / deploy `0418eb9`) |

**WP7 sandbox run complete when:** Gates A–C satisfied, evidence captured, cleanup verified fail-closed within the bounded window.
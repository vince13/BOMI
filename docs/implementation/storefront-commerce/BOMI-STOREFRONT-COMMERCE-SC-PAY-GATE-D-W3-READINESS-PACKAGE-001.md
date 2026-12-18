# SC-PAY — Gate D & W3 readiness package 001

**Date:** 18 December 2026 (UTC)  
**Purpose:** Post–W2 closure assessment for owner authorization of **Gate D** (formal hosted webhook ingress verify) and **W3** (provider-scoped end-to-end ingress). **Does not authorize execution.**

**Canonical W2 evidence (git):** `7529f741bee08cddff2a7e91cad9da45dfc82860` on `origin/main`  
**INT-01 DB apply package:** `c6d5070cfbaa34eb63b15fa29396de157f7e30a2`  
**Staging API (Render):** `bomi-api-staging` · `srv-dcbdslflk1mc73d6v2qg` · `https://bomi-gtxf.onrender.com`

---

## 1. SC-PAY milestone status (hosted staging vs local)

| Layer | Status | Evidence pointer |
|-------|--------|------------------|
| **Local implementation** (INT-01 code, migrations as files, disposable suites) | **Accepted** at successive SHAs; R4-H rehearsal PASS at `c6d5070` | Remediation package 001; execution doc §5 |
| **R3-H / R4-H hosted DB** | **COMPLETE** | [R3/R4 execution 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-HOSTED-STAGING-EXECUTION-001.md) |
| **W1 webhook login** | **COMPLETE** | Owner record 002; protected credential preflight (not in git) |
| **W2 Render `DATABASE_URL_PAYMENT_WEBHOOK` + API pool** | **COMPLETE** | `7529f74`; deploy `dep-dcik453l550s73b1oq60` **live** on `7529f74` (docs-triggered rebuild; server image unchanged vs `d8f2532` code path) |
| **Gate D — formal ingress script** | **COMPLETE** — `all_ok: true` at `2026-12-18T14:31:06Z` (entry `dbfdeab`) | Execution doc §1c; owner record 002 |
| **W3 — provider E2E ingress** | **BLOCKED** (W3 + Gate G + provider gates; Gate D **no longer** a blocker) | This package §3 |
| **WP7 sandbox / outbound Paystack** | **Paused / not authorized** | WP7 run log 001 |
| **Residual COD HTTP (INT01R)** | **Open** — 3 cases in `sc-pay-int01r-residual-http-database.spec.ts` | Owner record 002 §COD; **non-blocking** for webhook ingress gates |

**Distinction:** Hosted **database boundary** and **dedicated webhook DB pool on staging API** are complete. **Production-ready payment ingress** (signed provider webhooks → paid intents) is **not** declared until Gate D, W3, and provider activation gates complete.

---

## 2. Gate D readiness

### 2.1 What Gate D executes

**Script:** `scripts/database/sc-pay-int01-gate-d-webhook-ingress-verify.mjs`  
**npm:** `pnpm test:sc-pay-int01-gate-d-webhook-ingress`  
**Connection:** **`DATABASE_URL_PAYMENT_WEBHOOK` only** (must be set in the **runner environment**; Render already has the variable for the API — Gate D is typically run **locally** with the same credential class, or from a controlled CI job — never print the URI).

**Behavior:** Read-only PostgreSQL assertions; **no provider traffic**; writes report to `.local/sc-pay-int01-gate-d-webhook-ingress-verify.json` (gitignored).

**Checks (in script):**

1. `session_user` is not `bomi_app`
2. Ingress login is member of `bomi_payment_webhook`, not `bomi_app`
3. After `SET LOCAL ROLE bomi_payment_webhook`, can EXECUTE `bomi.commerce_payment_webhook_resolve_intent(text,text)`
4. Ingress login **cannot** `SET LOCAL ROLE bomi_app`
5. Catalog: `bomi_app` cannot EXECUTE `bomi.commerce_payment_webhook_secret_payloads(...)`

**Not in scope:** Disposable Docker adversarial suites (remain separate); HTTP webhook signature tests (W2 already confirmed fail-closed on mock route); Supabase DDL; Render changes.

### 2.2 Prerequisites checklist

| Prerequisite | Status |
|--------------|--------|
| R4-H COMMIT (`0043`–`0050`, `008`, `033`) | **Met** |
| W1 `bomi_payment_webhook_login` provisioned | **Met** |
| W2 Render `DATABASE_URL_PAYMENT_WEBHOOK` configured | **Met** (key present; API pool operational) |
| `PaymentWebhookDatabasePool` + `PaymentWebhookRequestRunner` on deployed API | **Met** (`a6a4093` in ancestry; live deploy on `7529f74`) |
| Equivalence checks (W2 ingress-path SQL) | **`all_ok: true`** (six checks; same semantic as Gate D subset) |
| Owner authorization to **run** Gate D | **Required — not granted by W2** |

### 2.3 Expected changes when Gate D runs

| Surface | Change |
|---------|--------|
| Hosted Supabase | **None** (read-only) |
| Render | **None** |
| Repo | **Optional:** commit/push of **sanitized** evidence excerpt referencing `all_ok` and timestamp (not `.local` JSON with secrets) |
| `.local/` | New `sc-pay-int01-gate-d-webhook-ingress-verify.json` |

### 2.4 Rollback

Not applicable — Gate D is read-only. If results fail, **stop**; do not mutate DB to “fix”; diagnose against R4-H evidence and W1 credential class.

### 2.5 Verification criteria (pass)

- Process exit **0**; `all_ok: true` in report JSON  
- All five script check families **ok**  
- Cross-check owner record 002 “Implementation vs hosted” table updated to **Gate D ingress COMPLETE**

### 2.6 Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Wrong env var (app pool URI) | **High** | Use only `DATABASE_URL_PAYMENT_WEBHOOK`; script refuses unset var |
| Credential leakage in logs | **High** | Script does not print connection string; owner mandate: no URIs in reports |
| False confidence vs E2E | **Medium** | Gate D is **DB ingress ACL only**; W3 still required for HTTP + provider paths |
| Supabase `PUBLIC` role quirks | **Low** | Gate D avoids `has_function_privilege('PUBLIC', …)` |

### 2.7 Owner decisions still required for Gate D

1. **Explicit authorization** to run `pnpm test:sc-pay-int01-gate-d-webhook-ingress` against staging (credential via secure local file or CI secret).  
2. Whether to **record** pass in owner decision record 002 and migration register open-items (documentation only).  
3. **No** implication of W3, provider webhooks, or outbound enablement.

### 2.8 Gate D execution result (18 Dec 2026)

**GATE D PASS** — owner-authorized run at commit `dbfdeab4bf40b8d0b2268d8359b6dc6498f421e1`; exit **0**; **`all_ok: true`**; evidence SHA-256 `d89669791157172748936a3c862ac0bf1b53ad2b53eca71d07c87806748c7b9d`. See owner decision record 002 §Gate D.

---

## 3. W3 readiness

### 3.1 W3 objectives (as gated in owner record 002)

End-to-end **webhook ingress activation** on staging with explicit boundaries:

- Provider webhook URLs registered (Paystack sandbox first; Moniepoint **fail-closed** until signature contract)
- Signed HTTP delivery to staging API using **production code paths** (not mock-mode acceptance)
- Connection/credential resolution per business (INT-01 `commerce_business_payment_connection`)
- Intent transition via DB apply functions under webhook role isolation
- Evidence capture without live money movement beyond **authorized sandbox** scope

**Explicitly not production-ready until separately declared:** WP7 continuation, live keys, refunds, transfers, production Vercel, merchant onboarding at scale.

### 3.2 Dependencies

```mermaid
flowchart TD
  R4H[R4-H DB COMPLETE]
  W1[W1 login COMPLETE]
  W2[W2 Render pool COMPLETE]
  GD[Gate D formal script DONE]
  W3[W3 E2E ingress]
  Gcred[Gate G credentials Render]
  Goutbound[PAYMENT_ADAPTERS_OUTBOUND_ENABLED]
  Gpay[Paystack sandbox auth]
  Gmon[Moniepoint signature OD]

  GD --> W3
  Gcred --> W3
  Goutbound --> W3
  Gpay --> W3
  Gmon -.->|blocks Moniepoint path| W3
```

### 3.3 Provider integration requirements

| Provider | Webhook route | Verification | W3 readiness |
|----------|---------------|--------------|--------------|
| **Mock** | `/api/v1/commerce/webhooks/payments/mock` | Mock header / secret; **mock mode off** on staging | HTTP fail-closed **verified** (401); not a W3 completion substitute |
| **Paystack** | `/api/v1/commerce/webhooks/payments/paystack` | `Paystack-Signature` + `whsec_` | Needs Gate G secrets + sandbox authorization + dashboard webhook URL |
| **Moniepoint** | `/api/v1/commerce/webhooks/payments/moniepoint` | Subscription secret | **Fail-closed** until OD-MONIE-01 / authoritative algorithm |

### 3.4 Business connection & credential lifecycle

- Migrations **`0043`–`0048`**, **`008`**, **`033`** on staging (R4-H).  
- Operator APIs for connect/rotate/revoke (application code at deployed SHA).  
- Encrypted per-business secrets (`STOREFRONT_CREDENTIAL_KEYS` on Render — **present**; values not inspected).  
- W3 requires at least one **sandbox** business connection row + verified webhook signing secret alignment.

### 3.5 Tenant isolation & security

- Webhook DB path: dedicated login → `SET LOCAL ROLE bomi_payment_webhook` → DEFINER functions only.  
- App pool must not resolve webhook secrets (R4-H + W2 evidence).  
- Disposable: `test:sc-pay-webhook-secret-adversarial-disposable`, `test:sc-pay-wp2-webhook-role-disposable` — baseline **PASS** at R4-H; re-run at W3 entry SHA recommended.

### 3.6 Tests & evidence (expected for W3 acceptance)

| Class | Examples | When |
|-------|----------|------|
| **Gate D** | `test:sc-pay-int01-gate-d-webhook-ingress` | **Done** (18 Dec 2026 PASS) |
| **Hosted HTTP** | `test:hosted-sc-pay-wp2-staging` (extend per activation package) | After credentials + webhook registration |
| **Sandbox E2E** | Paystack test plan 001 / execution runbook | Owner-authorized sandbox only |
| **Disposable regression** | INT01R, adversarial, conn suites | At W3 entry commit; **exclude** weakening COD residual cases |

**Known failure (retain):** `test:sc-pay-int01r-http-disposable` **7/10** (COD/consent — track SC-ORD).

### 3.7 Paystack / Moniepoint limitations

- **Paystack:** Sandbox authorization proposal 001; outbound flag; `whsec_` rotation; no charges without explicit sandbox gate.  
- **Moniepoint:** Webhooks remain **rejected** without verified signature implementation (WP4/WP6 docs).  
- **WP7:** Paused at Gate A — **not** a prerequisite for INT-01 DB or Gate D; **may** overlap with Paystack sandbox work only after separate WP7 resume authorization.

### 3.8 Local prep vs hosted/provider work

| Can prepare locally (parallel) | Requires hosted / provider |
|------------------------------|------------------------------|
| Test fixtures, disposable replay, documentation, runbook dry-runs | Render secret install (Gate G) |
| Code review of webhook controllers/adapters | Paystack dashboard webhook registration |
| Extend hosted verification script **definitions** (no execution) | Sandbox `charge.success` delivery |
| Security review of connection API | Moniepoint contract confirmation |

### 3.9 W3 readiness verdict

**W3 BLOCKED** — Gate D **satisfied**; still requires **explicit W3 authorization**, **Gate G credentials**, **Paystack sandbox authorization**; Moniepoint path blocked by signature contract. **EXECUTION NOT AUTHORIZED.**

---

## 4. Coordinated execution plan

### 4.1 Recommended sequence

1. ~~**Gate D**~~ — **complete** (18 Dec 2026).  
2. **Parallel prep** while awaiting provider credentials: disposable re-run at entry SHA, hosted script review, evidence templates.  
3. **Gate G** — Render Paystack secrets + `PAYMENT_ADAPTERS_OUTBOUND_ENABLED=1` (owner only).  
4. **Paystack sandbox gate** (INT-02 **H** or Paystack proposal 001) — register webhook URL to staging.  
5. **W3** — sandbox webhook + DB state verification + hosted test script.  
6. **WP7 / Moniepoint** — only after separate owner gates (not parallel with W3 critical path).

### 4.2 Safe concurrency

| Concurrent | Sequential |
|------------|------------|
| Gate D doc update + local disposable re-runs | W3 mandate before provider E2E |
| Runbook / evidence template prep | Credentials before Paystack E2E |
| Security review (read-only) | Outbound flag after secrets present |
| COD residual fix track (SC-ORD) | Moniepoint W3 path after OD-MONIE-01 |

### 4.3 Backups before future hosted mutation

- **Gate D:** none required (read-only).  
- **W3 / provider:** no new INT-01 migrations anticipated; if any future payment migration: full `pg_dump` per R4-H pattern (`.local/backups/`).  
- **Rollback:** disable outbound flag; revoke provider webhooks; redeploy prior API commit; connection row revoke in operator UI (not automated in W3 mandate).

---

## 5. Owner authorization requests (explicit)

| # | Authorization | Blocks |
|---|---------------|--------|
| 1 | ~~Run Gate D script~~ — **done** | — |
| 2 | Gate G — install Paystack (and optional Moniepoint) secrets on Render | Provider HTTP ingress |
| 3 | Paystack sandbox activation (proposal 001 / INT-02 H) | Charge + webhook E2E |
| 4 | W3 end-to-end ingress execution mandate | Declaring staging ingress production-ready |
| 5 | WP7 resume | Broader sandbox program |

---

## 6. Workstream cross-reference (18 Dec 2026)

| Workstream | Outcome |
|------------|---------|
| **A — Push W2 evidence** | `7529f74` on `origin/main` verified |
| **B — Governance reconciliation** | This package + patches to owner record 002, register, README index |
| **C — Gate D** | **PASS** (18 Dec 2026) |
| **D — W3 assessment** | §3 — **BLOCKED** |
| **E — Owner package** | This document |

**Final labels (post–Gate D):** `GATE D PASS` · `W3 BLOCKED` · `W3 EXECUTION NOT AUTHORIZED`
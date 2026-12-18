# SC-PAY INT-01 — R3-H / R4-H hosted staging execution evidence 001

**Status:** R3-H **COMPLETE**; R4-H **COMPLETE**; W1 **COMPLETE**; W2 **COMPLETE**; Gate D **COMPLETE** (formal ingress verify)  
**Date:** 18 December 2026 (UTC)  
**Supabase project ref:** `wadhuazwjgyvdcfceunu`  
**Database:** `postgres`  
**PostgreSQL:** 17.12  
**Approved package commit:** `c6d5070cfbaa34eb63b15fa29396de157f7e30a2`  
**Owner gates:** [Hosted activation owner decision record 002](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-HOSTED-ACTIVATION-OWNER-DECISION-RECORD-002.md)

**This record does not authorize or imply:** Formal Gate D script execution, W3 end-to-end ingress, provider webhook registration, provider API calls, or payment/sandbox activity.

---

## 1. Activation roadmap (owner-facing)

| Gate | Current status |
|------|----------------|
| **R3-H** — partial-object cleanup | **Complete** (18 Dec 2026) |
| **R4-H** — transactional INT-01 apply | **Complete** (18 Dec 2026) |
| **Migration register reconciliation** | Documented in `BOMI-MIGRATION-REGISTER-001.md` |
| **W1** — dedicated `bomi_payment_webhook_login` | **Complete** (18 Dec 2026) |
| **W2** — Render `DATABASE_URL_PAYMENT_WEBHOOK` | **Complete** (18 Dec 2026) |
| **Gate D** — formal script `sc-pay-int01-gate-d-webhook-ingress-verify.mjs` | **Complete** (18 Dec 2026) |
| **W3** — end-to-end webhook ingress verification | **Pending W3 authorization** |

---

## 1b. W1 / W2 staging webhook DB ingress (18 Dec 2026)

| Item | Evidence |
|------|----------|
| **W1 login** | `bomi_payment_webhook_login` on `wadhuazwjgyvdcfceunu`; credential preflight **PASS** (sanitized URI checks + `SET LOCAL ROLE bomi_payment_webhook`) |
| **Secret reference** | `.local/sc-pay-secrets/payment-webhook-login-2026-12-18T08-24-11-809Z.json` (mode **600**; values not in repo) |
| **GitHub / API code deploy** | `dep-dcihqteq1p3s73fhai1g` → **`d8f2532`** (includes `PaymentWebhookDatabasePool` from `a6a4093` ancestry) |
| **Render env + restart** | `DATABASE_URL_PAYMENT_WEBHOOK` **key present** on `srv-dcbdslflk1mc73d6v2qg`; post-env deploy **`dep-dcijqd6k1f9s73b9tvr0`** **live** (`service_updated`) |
| **Staging HTTP** | Unsigned / invalid-signature mock webhook → **401** `webhook_signature_invalid` (not **503** `database_not_configured`) |
| **App pool isolation** | `bomi_app` ∉ webhook role; cannot EXECUTE webhook-only functions; `SET ROLE` escalation **42501** |
| **Targeted tests** | `test:sc-pay-wp2-webhook-role-disposable` **4/4 PASS**; ingress-path SQL checks **all_ok** (local, same credential class as Render) |
| **W2 governance commit** | `7529f741bee08cddff2a7e91cad9da45dfc82860` on **`origin/main`** |
| **Live API deploy (post-push)** | `dep-dcik453l550s73b1oq60` · **live** · `7529f74` · `new_commit` (~2026-12-18T14:25:10Z) |

---

## 1c. Gate D — formal webhook ingress verify (18 Dec 2026)

| Item | Evidence |
|------|----------|
| **Owner authorization** | Gate D formal execution (18 Dec 2026) |
| **Entry commit** | `dbfdeab4bf40b8d0b2268d8359b6dc6498f421e1` |
| **Command** | `pnpm test:sc-pay-int01-gate-d-webhook-ingress` · exit **0** · **`all_ok: true`** |
| **Checks** | 6/6 PASS — dedicated `session_user`, webhook-only membership, `SET LOCAL ROLE bomi_payment_webhook`, resolve EXECUTE, no `bomi_app` assumption, app cannot EXECUTE `secret_payloads` |
| **Evidence file** | `.local/sc-pay-int01-gate-d-webhook-ingress-verify.json` · SHA-256 `d8966979…8c7b9d` |
| **Regression** | `test:sc-pay-wp2-webhook-role-disposable` **4/4 PASS** (same day) |

---

## 2. Gate R3-H — hosted cleanup

| Item | Evidence |
|------|----------|
| **Script** | `scripts/database/sc-pay-int01-r3-cleanup-staging.sql` · SHA-256 `35dbf2e8cae385e0d1287f1d9c64fb408d7132f52907a3f160e78074f5eb3092` |
| **Backup** | `.local/backups/bomi-staging-pre-sc-pay-r3h-20261218T080012Z.dump` |
| **Backup SHA-256** | `23cec43c69f650c313723d7681639708060ec04657e8d88791cbb29f5bc2e609` |
| **Backup integrity** | `pg_restore --list` OK |
| **Transaction** | **COMMIT** ~`2026-12-18T08:02:36Z`–`08:02:37Z` |
| **Targets dropped** | `commerce_business_payment_connection_event`, `commerce_business_payment_connection`, `_sc_pay_gate_c_probe` |
| **WP1 preserved** | `commerce_payment_intents` intact; intent count **0** before/after |
| **Pre inventory** | `.local/sc-pay-int01-hosted-full-inventory-2026-12-18T08-02-26-826Z.json` |
| **Post inventory** | `.local/sc-pay-int01-hosted-full-inventory-2026-12-18T08-02-49-575Z.json` |

---

## 3. Gate R4-H — transactional INT-01 apply

### 3.1 Gate A backup (R4-H)

| Field | Value |
|-------|--------|
| **Path** | `.local/backups/bomi-staging-pre-sc-pay-r4h-20261218T080600Z.dump` |
| **UTC** | `2026-12-18T08:06:00Z` (archive ~08:06:03 WAT) |
| **Bytes** | 3,122,446 |
| **SHA-256** | `d7b6f81e08ba169838b380e633775ec6d7a0c4c075431edf326e8adf303bcacf` |
| **Integrity** | `pg_restore --list` OK (3489 TOC entries) |

### 3.2 Gate B preflight

Structured preflight **PASS**: R3 targets absent; WP1/WP2 present; INT-01 absent; no `connection_id`; `bomi_app` member of `bomi_payment_webhook` (**expected pre-0050**); `bomi_payment_owner` BYPASSRLS; `bomi_payment_webhook` NOBYPASSRLS; pre-0049 apply_result without `late_success_review`; intents **0**, orders **8**.

**Inventory:** `.local/sc-pay-int01-hosted-full-inventory-2026-12-18T08-08-47-164Z.json`

### 3.3 Gate C checksums

All ten files at `c6d5070…` matched mandated SHA-256 (0043–0050, `008`, `033`).

### 3.4 Gate D apply attempts

| Attempt | Start (UTC) | End (UTC) | Outcome |
|---------|-------------|-----------|---------|
| **1** | `2026-12-18T08:09:10.071Z` | `2026-12-18T08:09:12.787Z` | **ROLLBACK** — in-transaction verify called `has_function_privilege('PUBLIC', …)`; on hosted Supabase **`role "PUBLIC" does not exist`**. **No schema committed.** |
| **2** | `2026-12-18T08:09:34.082Z` | `2026-12-18T08:09:37.023Z` | **COMMIT** — all stages applied; in-transaction verify **ok: true**. |

**Apply order (committed run):** `0043` → `0044` → `0045` → `0046` → `0047` → `0048` → `0049` → `0050` → `database/functions/008_payment_connections.sql` → `database/policies/033_commerce_payment_connections_rls.sql`

**Data unchanged:** intents **0→0**, orders **8→8**.

### 3.5 Post-commit database posture (summary)

- INT-01 connection, event, secret, policy, and `commerce_payment_late_success_review` objects present; `commerce_payment_intents.connection_id` nullable **YES**; FK present; `late_success_review` in provider-event apply_result CHECK.
- Secret and related INT-01 tables: RLS **enabled**, **FORCE RLS** **true** (BOMI `033`).
- **`0050` webhook-ingress principal boundary:** `pg_has_role('bomi_app', 'bomi_payment_webhook', 'MEMBER')` **false**; `bomi_app` cannot EXECUTE `commerce_payment_webhook_secret_payloads` / `commerce_payment_webhook_resolve_intent`; `bomi_payment_webhook` can EXECUTE 4-arg `secret_payloads`; **no** `bomi_payment_webhook_login` role created.
- **`bomi_payment_owner`:** BYPASSRLS **retained** (intentional per `0037` / SECURITY DEFINER design). **`bomi_payment_webhook`:** NOBYPASSRLS.
- Sample `public` table owners remain **`postgres`** (connections, secrets, intents).

**Post inventory:** `.local/sc-pay-int01-hosted-full-inventory-2026-12-18T08-09-47-611Z.json`

---

## 4. Hosted verification limitation (PUBLIC privilege checks)

On Supabase staging, `has_function_privilege('PUBLIC', …)` errors with **`role "PUBLIC" does not exist`**. For hosted evidence, use **`information_schema.routine_privileges`** (count of `grantee = 'PUBLIC'` and `privilege_type = 'EXECUTE'`) as documented in `scripts/database/hosted-onboarding-post-check.mjs`. R4-H in-transaction verify (attempt 2) and post-apply read-only checks used this alternative; **0** PUBLIC EXECUTE grants on `commerce_payment_webhook_secret_payloads`.

The file `scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql` still contains the `PUBLIC` form for portable PostgreSQL; operators on Supabase should use the routine-privileges pattern when that query fails.

---

## 5. Local / disposable regression (R4-H mandate §7)

Executed at package commit `c6d5070…`; **no hosted mutation** from these suites.

| Suite | Result |
|-------|--------|
| `pnpm test:sc-pay-int01-r3r4-rehearsal` | **3/3 PASS** |
| `pnpm test:sc-pay-webhook-secret-adversarial-disposable` | **9/9 PASS** |
| `pnpm test:sc-pay-conn-disposable` | **14/14 PASS** |
| `pnpm test:sc-pay-wp2-webhook-role-disposable` | **4/4 PASS** |
| `pnpm test:sc-pay-bypassrls-isolation-disposable` | **all_ok** |
| `pnpm test:sc-pay-int01r-residual-disposable` | **11/11 PASS** |
| `pnpm test:sc-pay-wp1-disposable` | **37/37 PASS** |
| `pnpm test:sc-pay-wp1-verify-disposable` | **7/7 PASS** |
| `pnpm test:sc-pay-wp2-http-disposable` | **10/10 PASS** |
| `apps/server` `tsc` + build | **PASS** |

**Not run (excluded):** `test:sc-pay-int01-gate-d-webhook-ingress` (requires W1+W2 + `DATABASE_URL_PAYMENT_WEBHOOK`).

### 5.1 COD consent HTTP baseline (SC-ORD / consent — separate from webhook ingress)

`pnpm test:sc-pay-int01r-http-disposable` → `sc-pay-int01r-residual-http-database.spec.ts`: **7 passed, 3 failed** (fixture/consent path; **does not** weaken consent enforcement).

| Case | Expected | Actual |
|------|----------|--------|
| Business COD disabled | **409** | **400** |
| Business COD enabled, storefront unrestricted | **201** | **400** |
| Storefront restriction despite business COD enabled | **409** | **400** |

Disposable SQL regression for COD policy (`test:sc-pay-int01r-residual-disposable`, conn suite) **PASS**. Track HTTP fixture work under **SC-ORD / storefront consent**; not a blocker for R3-H/R4-H database activation.

---

## 6. Explicit exclusions (confirmed not performed)

Gate D **hosted ingress** script, W1 login creation, W2 Render env, W3 E2E ingress, deploy, provider credentials/APIs/webhooks, Paystack sandbox charges, WP7, production, git push during execution mandates.

---

## 7. Related records

- Migration index: `docs/implementation/BOMI-MIGRATION-REGISTER-001.md`
- Preparation / checksums: [R3/R4 remediation package 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-REMEDIATION-PACKAGE-001.md)
- INT-02 legacy gates A–I: superseded for **apply** by R4-H; see reconciliation note in [INT-02 owner decision record 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-02-OWNER-DECISION-RECORD-001.md)
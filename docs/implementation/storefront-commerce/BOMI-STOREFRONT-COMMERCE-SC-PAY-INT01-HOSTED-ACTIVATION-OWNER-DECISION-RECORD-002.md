# SC-PAY INT-01 — Hosted activation owner decision record 002

**Purpose:** Independent owner gates for INT-01 hosted staging activation after webhook adversarial review.  
**Authority package:** [R3/R4 remediation package 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-REMEDIATION-PACKAGE-001.md)  
**Hosted execution evidence:** [R3-H / R4-H execution 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-HOSTED-STAGING-EXECUTION-001.md)  
**Repository package commit (R4-H apply):** `c6d5070cfbaa34eb63b15fa29396de157f7e30a2`  
**Staging Supabase project ref:** `wadhuazwjgyvdcfceunu`  
**Staging API (Render):** `bomi-api-staging` · `https://bomi-gtxf.onrender.com` (`srv-dcbdslflk1mc73d6v2qg`)

**Approving any single gate does not authorize any other gate.**

---

## Activation roadmap

| Gate | Current status |
|------|----------------|
| **R3-H** | **Complete** (18 Dec 2026) |
| **R4-H** | **Complete** (18 Dec 2026) |
| **Migration register reconciliation** | **Complete** (documentation pass 18 Dec 2026) |
| **W1** — dedicated webhook login | **Not authorized** |
| **W2** — Render dedicated database URL | **Not authorized** |
| **Gate D** — hosted ingress verification | **Pending W1/W2** |
| **W3** — end-to-end ingress verification | **Pending Gate D** |

Database INT-01 activation is **complete** on staging. **Webhook HTTP ingress** is **not** operational until W1, W2, Gate D, and W3 complete under separate authorization.

---

## Gate summary

| Gate | Activity | Verdict | Owner decision | Date |
|------|----------|---------|----------------|------|
| **R3-H** | Hosted partial-object cleanup | **COMPLETE** | Executed | 2026-12-18 |
| **R4-H** | Hosted transactional INT-01 apply | **COMPLETE** | Executed | 2026-12-18 |
| **D** | Post-apply read-only SQL + register | **Admin SQL complete**; **ingress verify pending** | Partial | 2026-12-18 |
| **W1** | Provision `bomi_payment_webhook_login` on Supabase | **NOT AUTHORIZED** (exec) | — | |
| **W2** | Render `DATABASE_URL_PAYMENT_WEBHOOK` | **NOT AUTHORIZED** (exec) | — | |
| **W3** | Webhook ingress activation (dedicated pool + provider boundaries) | **BLOCKED** until W1+W2+Gate D ingress | — | |

**Not implied:** WP7, provider credentials, webhook registration, deploy, production.

---

## Gate R3-H — Hosted cleanup **COMPLETE**

**Script:** `scripts/database/sc-pay-int01-r3-cleanup-staging.sql` · SHA-256 `35dbf2e8cae385e0d1287f1d9c64fb408d7132f52907a3f160e78074f5eb3092`

**Targets only:** `commerce_business_payment_connection_event`, `commerce_business_payment_connection`, `_sc_pay_gate_c_probe`.

**Backup:** `.local/backups/bomi-staging-pre-sc-pay-r3h-20261218T080012Z.dump` · SHA-256 `23cec43c69f650c313723d7681639708060ec04657e8d88791cbb29f5bc2e609`

**Outcome:** Transaction **COMMIT** ~`2026-12-18T08:02:36Z`–`08:02:37Z`; WP1 intents preserved (0 rows before/after).

**Evidence:** [R3-H / R4-H execution 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-HOSTED-STAGING-EXECUTION-001.md) §2.

---

## Gate R4-H — Hosted transactional migration **COMPLETE**

**Ordered apply (committed transaction):** `0043`–`0050`, `008_payment_connections.sql`, `033` — checksums in remediation package §5.2 at commit `c6d5070…`.

**R4-H backup:** `.local/backups/bomi-staging-pre-sc-pay-r4h-20261218T080600Z.dump` · SHA-256 `d7b6f81e08ba169838b380e633775ec6d7a0c4c075431edf326e8adf303bcacf`

**Apply attempts:**

1. **ROLLBACK** `2026-12-18T08:09:10Z`–`08:09:12Z` — in-transaction verify used `has_function_privilege('PUBLIC', …)` (fails on Supabase hosted). **No commit.**
2. **COMMIT** `2026-12-18T08:09:34Z`–`08:09:37Z` — all stages + in-transaction verify **ok: true**.

**Post-commit database security posture (verified read-only):**

- Dedicated webhook-ingress **principal architecture** in DB: `0050` + hardened `008`.
- `pg_has_role('bomi_app', 'bomi_payment_webhook', 'MEMBER')` **false** (supersedes historical `0041` grant).
- `bomi_app` **cannot** EXECUTE `commerce_payment_webhook_secret_payloads` or `commerce_payment_webhook_resolve_intent`.
- INT-01 secret table **FORCE RLS**; `bomi_app` **0** SELECT grants on secret table.
- `bomi_payment_owner` **BYPASSRLS** retained (intentional). `bomi_payment_webhook` **NOBYPASSRLS**.
- **`bomi_payment_webhook_login` not provisioned** (W1).

**Evidence:** [R3-H / R4-H execution 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-HOSTED-STAGING-EXECUTION-001.md) §3; register `BOMI-MIGRATION-REGISTER-001.md`.

---

## Gate D — Post-apply verification

**Read-only admin SQL (after R4-H COMMIT):** **Complete** 18 Dec 2026 — INT-01 objects, role membership, ACLs, FORCE RLS, and apply_result CHECK verified. On Supabase, prefer `information_schema.routine_privileges` over `has_function_privilege('PUBLIC', …)` (see execution doc §4).

**Hosted webhook ingress verification:** `node scripts/database/sc-pay-int01-gate-d-webhook-ingress-verify.mjs` with **`DATABASE_URL_PAYMENT_WEBHOOK`** — **not run**; **pending W1 + W2**. Does not expose secrets when run; **not** a substitute for disposable adversarial tests, which validate implementation semantics locally.

**Register update:** `0043`–`0050`, `008`, `033` recorded applied in `BOMI-MIGRATION-REGISTER-001.md` (documentation reconciliation 18 Dec 2026).

---

## Gate W1 — Dedicated webhook login (Supabase) — **NOT AUTHORIZED**

**Role name:** `bomi_payment_webhook_login`

| Attribute | Required |
|-----------|----------|
| LOGIN | **true** |
| SUPERUSER / BYPASSRLS / CREATEDB / CREATEROLE / REPLICATION | **false** |
| INHERIT | **false** |
| Membership | **`bomi_payment_webhook` only** |
| Must not be member of | `bomi_app`, `bomi_login`, `bomi_payment_owner` |

**Current staging:** Role **does not exist** (correct for post-R4-H boundary).

**Owner language:** *“I authorize creation of `bomi_payment_webhook_login` on staging with the specification above.”*

---

## Gate W2 — Render environment — **NOT AUTHORIZED**

**Service:** `bomi-api-staging` (`srv-dcbdslflk1mc73d6v2qg`)

**Variable:** `DATABASE_URL_PAYMENT_WEBHOOK` — session pooler URI for **`bomi_payment_webhook_login`** only.

**Current staging:** Variable **not configured** (Nest webhook pool remains fail-closed without it).

**Owner language:** *“I authorize setting `DATABASE_URL_PAYMENT_WEBHOOK` on staging API and accepting the resulting deploy.”*

---

## Gate W3 — Webhook ingress activation — **BLOCKED**

**Prerequisites:** R4-H **COMMIT** (done); Gate D **ingress** verify; W1 complete; W2 deployed; disposable adversarial suite PASS at approved SHA.

**Not production-ready:** No Paystack/Moniepoint dashboard registration, no sandbox charges, no WP7 until separately approved.

---

## Implementation vs hosted ingress verification

| Layer | Status |
|-------|--------|
| Disposable adversarial + conn + WP1/WP2 + INT01R SQL (R4-H report) | **PASS** at `c6d5070…` |
| Hosted DB schema + ACL boundary (R4-H) | **COMPLETE** |
| Hosted webhook **ingress** path (`DATABASE_URL_PAYMENT_WEBHOOK` + login) | **Outstanding** |

---

## COD HTTP baseline exception (SC-ORD / consent — non-blocking for webhook gates)

| Test file | Cases | Symptom | Relation to webhook pool |
|-----------|-------|---------|---------------------------|
| `sc-pay-int01r-residual-http-database.spec.ts` | R2 × 3 | **400** vs 409/201 | **Unrelated** — storefront order/consent fixture |

| Case | Expected | Actual |
|------|----------|--------|
| Business COD disabled | 409 | 400 |
| Business COD enabled, storefront unrestricted | 201 | 400 |
| Storefront restriction despite business COD enabled | 409 | 400 |

**Payment / INT-01 database activation does not depend on these HTTP cases.** Track under **SC-ORD / consent** fixture work; do not weaken consent validation.

**R4-H disposable regression:** `test:sc-pay-int01r-http-disposable` **7/10** (three failures above); all other listed suites **PASS** — see execution doc §5.

---

## Hosted verification note (PUBLIC grants)

Supabase staging: `has_function_privilege('PUBLIC', …)` → `role "PUBLIC" does not exist`. Accepted alternative: `information_schema.routine_privileges` with `grantee = 'PUBLIC'` for EXECUTE audit (`scripts/database/hosted-onboarding-post-check.mjs` pattern).
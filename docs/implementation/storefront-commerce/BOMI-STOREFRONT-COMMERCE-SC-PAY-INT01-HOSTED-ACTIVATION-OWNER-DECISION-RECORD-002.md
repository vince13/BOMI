# SC-PAY INT-01 — Hosted activation owner decision record 002

**SC-PAY status:** **`CONTROLLED DEFERRAL — PROVIDER ACTIVATION AWAITING CREDENTIALS`** (owner decision 18 Dec 2026). Provider activation / W3 / WP7 remain frozen until credentials and separate authorization. See [controlled deferral 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-CONTROLLED-DEFERRAL-001.md).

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
| **W1** — dedicated webhook login | **Complete** (18 Dec 2026) |
| **W2** — Render dedicated database URL | **Complete** (18 Dec 2026) |
| **Gate D** — formal hosted ingress script | **Complete** (18 Dec 2026) |
| **W3** — end-to-end ingress verification | **Pending W3 authorization** (Gate D done) |

Database INT-01 activation, **dedicated webhook DB pool**, and **Gate D** are **complete**. **Provider activation and W3 E2E** are **deferred** (credentials unavailable) — not a rollback of completed gates.

---

## Gate summary

| Gate | Activity | Verdict | Owner decision | Date |
|------|----------|---------|----------------|------|
| **R3-H** | Hosted partial-object cleanup | **COMPLETE** | Executed | 2026-12-18 |
| **R4-H** | Hosted transactional INT-01 apply | **COMPLETE** | Executed | 2026-12-18 |
| **D** | Post-apply read-only SQL + register; **formal ingress script** | **COMPLETE** — admin SQL + `pnpm test:sc-pay-int01-gate-d-webhook-ingress` **PASS** (`all_ok: true`, 6/6 checks) | Executed | 2026-12-18 |
| **W1** | Provision `bomi_payment_webhook_login` on Supabase | **COMPLETE** | Executed | 2026-12-18 |
| **W2** | Render `DATABASE_URL_PAYMENT_WEBHOOK` | **COMPLETE** | Executed | 2026-12-18 |
| **W3** | Webhook ingress activation (provider + E2E) | **DEFERRED** — credentials + owner re-authorization | Owner deferral | 2026-12-18 |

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
- At R4-H commit time **`bomi_payment_webhook_login` not yet provisioned**; **W1 complete** afterward (18 Dec 2026).

**Evidence:** [R3-H / R4-H execution 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-HOSTED-STAGING-EXECUTION-001.md) §3; register `BOMI-MIGRATION-REGISTER-001.md`.

---

## Gate D — Post-apply verification

**Read-only admin SQL (after R4-H COMMIT):** **Complete** 18 Dec 2026 — INT-01 objects, role membership, ACLs, FORCE RLS, and apply_result CHECK verified. On Supabase, prefer `information_schema.routine_privileges` over `has_function_privilege('PUBLIC', …)` (see execution doc §4).

**Formal hosted webhook ingress verification:** **EXECUTED** 18 Dec 2026 under owner Gate D authorization.

| Item | Evidence |
|------|----------|
| **Command** | `pnpm test:sc-pay-int01-gate-d-webhook-ingress` (connection via **`DATABASE_URL_PAYMENT_WEBHOOK` only** in runner env) |
| **Entry commit** | `dbfdeab4bf40b8d0b2268d8359b6dc6498f421e1` on `main` |
| **Exit status** | **0** |
| **`all_ok`** | **true** (6/6 checks) |
| **`session_user`** | `bomi_payment_webhook_login` (not `bomi_app`) |
| **Membership** | Member of `bomi_payment_webhook`; **not** member of `bomi_app` |
| **`SET LOCAL ROLE`** | `bomi_payment_webhook` — EXECUTE on `commerce_payment_webhook_resolve_intent`; **cannot** assume `bomi_app` |
| **App isolation** | `bomi_app` cannot EXECUTE `commerce_payment_webhook_secret_payloads` (catalog check) |
| **Collected** | `2026-12-18T14:31:06.425Z` |
| **Local evidence file** | `.local/sc-pay-int01-gate-d-webhook-ingress-verify.json` (gitignored) · SHA-256 `d89669791157172748936a3c862ac0bf1b53ad2b53eca71d07c87806748c7b9d` |

Does **not** substitute for disposable adversarial tests or W3 provider E2E. **W3 remains separately authorized.**

**Register update:** `0043`–`0050`, `008`, `033` recorded applied in `BOMI-MIGRATION-REGISTER-001.md` (documentation reconciliation 18 Dec 2026).

---

## Gate W1 — Dedicated webhook login (Supabase) — **COMPLETE**

**Role name:** `bomi_payment_webhook_login`

| Attribute | Required |
|-----------|----------|
| LOGIN | **true** |
| SUPERUSER / BYPASSRLS / CREATEDB / CREATEROLE / REPLICATION | **false** |
| INHERIT | **false** |
| Membership | **`bomi_payment_webhook` only** |
| Must not be member of | `bomi_app`, `bomi_login`, `bomi_payment_owner` |

**Staging evidence (18 Dec 2026):** Role **exists**; member of **`bomi_payment_webhook` only**; credential preflight **PASS** (protected file `.local/sc-pay-secrets/payment-webhook-login-2026-12-18T08-24-11-809Z.json`, mode **600**). Password values are not recorded in repo documentation.

---

## Gate W2 — Render environment — **COMPLETE**

**Service:** `bomi-api-staging` (`srv-dcbdslflk1mc73d6v2qg`) · `https://bomi-gtxf.onrender.com`

**Variable:** `DATABASE_URL_PAYMENT_WEBHOOK` — **present** on service (value in Render secret store only; not in git).

**W2 evidence commit (git):** `7529f741bee08cddff2a7e91cad9da45dfc82860` · pushed **`origin/main`** 18 Dec 2026.

**Deployments:** env update `dep-dcijqd6k1f9s73b9tvr0` (**live** `d8f2532`, `service_updated`); post-push `dep-dcik453l550s73b1oq60` (**live** `7529f74`, `new_commit`, docs-only — API behavior unchanged).

**Runtime checks:** Staging mock webhook returns **`webhook_signature_invalid` (401)** when unsigned/invalid signature (not **`database_not_configured` (503)**). Dedicated pool implementation: `PaymentWebhookDatabasePool` (`max: 8`, no fallback to app pool).

**Formal Gate D script** (`sc-pay-int01-gate-d-webhook-ingress-verify.mjs`) was **not** run under W2; ingress-path SQL checks against configured credential **PASS** separately.

---

## Gate W3 — Webhook ingress activation — **DEFERRED**

**Prerequisites satisfied:** R4-H, W1, W2, Gate D **PASS**; disposable adversarial baseline at R4-H.

**Owner deferral:** Paystack/Moniepoint credentials unavailable; **W3 execution not authorized** until [resumption checklist](BOMI-STOREFRONT-COMMERCE-SC-PAY-CONTROLLED-DEFERRAL-001.md) and explicit W3 mandate.

**Freeze:** No provider webhooks, sandbox charges, outbound enablement, or WP7 under deferral.

---

## Implementation vs hosted ingress verification

| Layer | Status |
|-------|--------|
| Disposable adversarial + conn + WP1/WP2 + INT01R SQL (R4-H report) | **PASS** at `c6d5070…` |
| Hosted DB schema + ACL boundary (R4-H) | **COMPLETE** |
| W1 login + W2 Render dedicated URL + staging API pool | **COMPLETE** (18 Dec 2026) |
| Formal Gate D ingress script | **COMPLETE** (18 Dec 2026) |
| W3 provider HTTP E2E | **Separate authorization** |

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
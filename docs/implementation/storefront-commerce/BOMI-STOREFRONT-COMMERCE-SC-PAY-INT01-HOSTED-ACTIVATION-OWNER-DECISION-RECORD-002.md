# SC-PAY INT-01 — Hosted activation owner decision record 002

**Purpose:** Independent owner gates for INT-01 hosted staging activation after webhook adversarial review.  
**Authority package:** [R3/R4 remediation package 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-REMEDIATION-PACKAGE-001.md)  
**Repository preparation baseline:** `d327345d29b03e90c22040f8522f5a059b8bd76b`  
**Staging Supabase project ref:** `wadhuazwjgyvdcfceunu`  
**Staging API (Render):** `bomi-api-staging` · `https://bomi-gtxf.onrender.com` (`srv-dcbdslflk1mc73d6v2qg`)

**Approving any single gate does not authorize any other gate.**

---

## Gate summary

| Gate | Activity | Verdict (prep) | Owner decision | Date |
|------|----------|----------------|----------------|------|
| **R3-H** | Hosted partial-object cleanup | **READY** | Approve / Defer | |
| **R4-H** | Hosted transactional INT-01 apply | **READY** | Approve / Defer | |
| **D** | Read-only post-apply SQL (Gate D) | **READY** | Approve / Defer | |
| **W1** | Provision `bomi_payment_webhook_login` on Supabase | **READY** (spec) / **NOT AUTHORIZED** (exec) | Approve / Defer | |
| **W2** | Render `DATABASE_URL_PAYMENT_WEBHOOK` | **READY** (spec) / **NOT AUTHORIZED** (exec) | Approve / Defer | |
| **W3** | Webhook ingress activation (dedicated pool + provider boundaries) | **BLOCKED** until W1+W2+D | Approve / Defer | |

**Not implied:** INT-02 Gates C–I (legacy), WP7, provider credentials, webhook registration, deploy, production.

---

## Gate R3-H — Hosted cleanup

**Script:** `scripts/database/sc-pay-int01-r3-cleanup-staging.sql` · SHA-256 `35dbf2e8cae385e0d1287f1d9c64fb408d7132f52907a3f160e78074f5eb3092`

**Targets only:** `commerce_business_payment_connection_event`, `commerce_business_payment_connection`, `_sc_pay_gate_c_probe`.

**Preconditions (fail-closed):** zero rows in partial tables; no secret table; no INT-01 functions; no `commerce_payment_intents.connection_id`; WP1 intents must exist post-drop.

**Preflight:** `sc-pay-int01-r3-pre-cleanup-readonly.sql` · SHA-256 `3d03e1d9eb1a628eb82ba320696b7ccf2a6d33999c939efde2db6794da0b766c`

**Fresh inventory:** `.local/sc-pay-int01-hosted-full-inventory-2026-12-18T07-48-05-145Z.json` — matches package §2 (partial tables, 0 rows, probe present).

**Backup:** Gate A dump `.local/backups/bomi-staging-pre-sc-pay-int01-20261218T050703Z.dump` or newer before execution.

**Owner language:** *“I authorize execution of `sc-pay-int01-r3-cleanup-staging.sql` on `wadhuazwjgyvdcfceunu` after fresh inventory and pre-cleanup read-only SQL pass.”*

**COMMIT boundary:** Operator reviews transaction output, then **`COMMIT`** or **`ROLLBACK`** only.

---

## Gate R4-H — Hosted transactional migration

**Ordered apply (single transaction):** `0043`–`0049`, **`0050`**, `008_payment_connections.sql`, `033` — checksums in remediation package §5.2.

**Preflight:** `sc-pay-int01-hosted-preflight-readonly.sql` · SHA-256 `a5d372c9b4531a5f3511af92f2572dc6d8b166633ea43b84591d4acf9c32f300`

**Prerequisites:** R3-H **`COMMIT`** success; repo SHA matches preparation baseline; checksums verified locally.

**Rollback:** Failed step or failed in-txn smoke → **`ROLLBACK`** (disposable Scenario 3 PASS). Post-**`COMMIT`** mistake → full logical restore (no PITR on Free tier).

**Owner language:** *“I authorize a single transactional apply of INT-01 at checksums §5.2 on `wadhuazwjgyvdcfceunu`; **`COMMIT`** only if in-transaction checks pass.”*

**Note:** `0050` **precedes** hardened `008`. `0041` historical grant is superseded by `0050` revoke from `bomi_app`.

---

## Gate D — Post-apply read-only verification

**SQL:** `scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql` (run as admin read-only).

**Minimum expectations:** INT-01 objects present; `app_member_of_webhook_role = false`; `app_can_exec_resolve_intent = false`; `app_can_exec_secret_payloads = false`; secret FORCE RLS; DEFINER owners `bomi_payment_owner`; `bomi_payment_owner` BYPASSRLS; `bomi_payment_webhook` NOBYPASSRLS.

**Webhook ingress path (after W1+W2):** `node scripts/database/sc-pay-int01-gate-d-webhook-ingress-verify.mjs` with `DATABASE_URL_PAYMENT_WEBHOOK` set — does not expose secrets.

**Register update:** Propose `0043`–`0050`, `008`, `033` applied — **separate repo commit** only after Gate D PASS and owner approves register change.

---

## Gate W1 — Dedicated webhook login (Supabase)

**Role name:** `bomi_payment_webhook_login`

| Attribute | Required |
|-----------|----------|
| LOGIN | **true** |
| SUPERUSER / BYPASSRLS / CREATEDB / CREATEROLE / REPLICATION | **false** |
| INHERIT | **false** |
| Membership | **`bomi_payment_webhook` only** |
| Must not be member of | `bomi_app`, `bomi_login`, `bomi_payment_owner` |
| Schema | `USAGE` on `bomi` and `public` only (no CREATE on `public`) |
| Tables | **No** broad SELECT/INSERT grants |

**Procedure:** Owner creates LOGIN via Supabase SQL editor or admin `CREATE ROLE` + password; store password only in approved secret store; **`GRANT bomi_payment_webhook TO bomi_payment_webhook_login`**; run `0050` validation block (or re-run `0050` membership section after create).

**Verification (read-only catalog):** `to_regrole('bomi_payment_webhook_login')` exists; `pg_has_role('bomi_payment_webhook_login','bomi_payment_webhook','MEMBER')`; `pg_has_role('bomi_app','bomi_payment_webhook','MEMBER')` **false** after R4.

**Owner language:** *“I authorize creation of `bomi_payment_webhook_login` on staging with the specification above.”*

---

## Gate W2 — Render environment

**Service:** `bomi-api-staging` (`srv-dcbdslflk1mc73d6v2qg`)

**Variable:** `DATABASE_URL_PAYMENT_WEBHOOK` — Supabase **session pooler** URI for **`bomi_payment_webhook_login`** only (port **5432**, not transaction pooler).

**Manual install (no secrets in chat/git):**

1. Render Dashboard → **bomi-api-staging** → **Environment** → **Add environment variable**.
2. Key: `DATABASE_URL_PAYMENT_WEBHOOK`
3. Value: paste from secret store (pooler URL with webhook login user).
4. Mark **Secret**; save (triggers deploy when auto-deploy enabled).

**Fail-closed (Nest):** `PaymentWebhookDatabasePool` reads **only** this variable; missing → `DatabaseNotConfiguredError` on webhook routes; **no** fallback to `DATABASE_URL_APP` / `DATABASE_URL`.

**Owner language:** *“I authorize setting `DATABASE_URL_PAYMENT_WEBHOOK` on staging API and accepting the resulting deploy.”*

---

## Gate W3 — Webhook ingress activation

**Prerequisites:** R4-H **`COMMIT`**; Gate D PASS; W1 complete; W2 deployed; disposable adversarial suite PASS on preparation SHA.

**Verification:**

- `pnpm test:sc-pay-webhook-secret-adversarial-disposable`
- Hosted: `sc-pay-int01-gate-d-webhook-ingress-verify.mjs` against staging
- Mock webhook HTTP (no provider): `PAYMENT_WEBHOOK_MOCK_MODE=1` disposable HTTP suites

**Boundaries until separate approval:** No Paystack/Moniepoint dashboard webhook registration, no sandbox charges, no WP7.

**Owner language:** *“I authorize payment webhook HTTP ingress on staging using the dedicated pool; no live or sandbox provider money movement.”*

---

## COD HTTP baseline exception (non-blocking for R3/R4/W gates)

| Test file | Cases | Symptom | Relation to webhook pool |
|-----------|-------|---------|---------------------------|
| `sc-pay-int01r-residual-http-database.spec.ts` | R2 × 3 | **400** vs 409/201 | **Unrelated** — storefront order/consent fixture (`inactive consent policy` path) |

**Payment acceptance:** INT-01 migration and webhook secret boundary **do not depend** on these tests. Track as separate SC-ORD/consent fixture work.

---

## Preparation evidence (local, `d327345`)

| Suite | Result |
|-------|--------|
| `test:sc-pay-webhook-secret-adversarial-disposable` | PASS |
| `test:sc-pay-conn-disposable` | 14/14 |
| `test:sc-pay-wp2-webhook-role-disposable` | 4/4 |
| `test:sc-pay-bypassrls-isolation-disposable` | all_ok |
| `test:sc-pay-int01r-residual-disposable` | 11/11 |
| `test:sc-pay-wp1-disposable` | 37/37 |
| `test:sc-pay-int01-r3r4-rehearsal` | 3/3 |
| `test:sc-pay-wp2-http-disposable` | 10/10 |
| `test:sc-pay-int01r-http-disposable` | 7/10 (COD baseline) |
| `apps/server` tsc | clean |
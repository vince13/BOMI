# SC-PAY INT-01 — R3/R4 consolidated remediation package 001

**Status:** **R3-H COMPLETE**; **R4-H COMPLETE** (18 Dec 2026); W1/W2/Gate D ingress/W3 **not executed**  
**Hosted execution evidence:** [R3-H / R4-H execution 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-HOSTED-STAGING-EXECUTION-001.md)  
**R4-H package commit:** `c6d5070cfbaa34eb63b15fa29396de157f7e30a2`  
**Preparation baseline (historical):** `d327345d29b03e90c22040f8522f5a059b8bd76b`  
**Owner decision record:** [INT-01 hosted activation 002](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-HOSTED-ACTIVATION-OWNER-DECISION-RECORD-002.md)  
**Staging project:** `wadhuazwjgyvdcfceunu`  
**Gate A backup (pre–first Gate C):** `.local/backups/bomi-staging-pre-sc-pay-int01-20261218T050703Z.dump`  
**Backup SHA-256:** `b859373ad470e1365e7b064260bc8f2341cb41a553be77b26bcdfe6d4592fca6`

**Related:** [R1 completion](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R1-MIGRATION-OWNERSHIP-COMPLETION-REPORT-001.md), [Gate C assessment](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-GATE-C-REMEDIATION-PLAN-001.md), [INT-02 activation](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-02-HOSTED-STAGING-ACTIVATION-PACKAGE-001.md), [Owner gates A–I](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-02-OWNER-DECISION-RECORD-001.md)

**Important:** This document prepares hosted execution. **Approving readout of this package is not R3-H, R4-H, or Gate D.** Each hosted action requires a separate explicit authorization (§10).

---

## 1. Executive summary

| Item | State |
|------|--------|
| **R1** | Committed — `public` INT-01 tables stay **`postgres` owned**; `bomi` DEFINER functions **`bomi_payment_owner`**. |
| **Hosted INT-01** | **Complete (R4-H)** — `0043`–`0050`, `008`, `033` committed 18 Dec 2026 at `c6d5070…`. |
| **R3 cleanup** | **COMPLETE** on staging — partial tables + probe dropped 18 Dec 2026. |
| **R4 migrate** | **COMPLETE** — second txn **COMMIT**; first attempt **ROLLBACK** (verify `PUBLIC` quirk). |
| **Webhook ingress** | **Database boundary only** — `bomi_payment_webhook_login` **not** created; Render `DATABASE_URL_PAYMENT_WEBHOOK` **not** set; ingress verify **pending**. |
| **Blockers for ingress** | **W1, W2, Gate D (ingress script), W3** — separate authorization. |

---

## 2. Hosted state inventory (read-only)

**Pre-R4-H (Gate B):** `2026-12-18T08:08:47Z` UTC · `.local/sc-pay-int01-hosted-full-inventory-2026-12-18T08-08-47-164Z.json` — INT-01 absent; R3 targets absent; `bomi_app` ∈ `bomi_payment_webhook` (**pre-0050**).

**Post-R4-H (after COMMIT):** `2026-12-18T08:09:47Z` UTC · `.local/sc-pay-int01-hosted-full-inventory-2026-12-18T08-09-47-611Z.json`

**Tool:** `scripts/database/sc-pay-int01-hosted-full-inventory-readonly.mjs`

### 2.1 Objects present (post-R4-H)

| Object | State |
|--------|--------|
| `commerce_business_payment_connection` (+ event, secret, policy tables) | **Present**; owner **`postgres`**; **FORCE RLS** + policies (`033`) |
| `_sc_pay_gate_c_probe` | **Absent** (R3-H) |
| INT-01 functions (`commerce_public_cod_allowed`, webhook helpers, etc.) | **Present** (`008` after `0050`) |
| `commerce_payment_intents.connection_id` | **Present**, nullable |
| `0049` `late_success_review` in apply_result CHECK | **Present** |
| `pg_has_role('bomi_app', 'bomi_payment_webhook', 'MEMBER')` | **false** |
| `bomi_payment_webhook_login` | **Absent** (W1 not run) |

WP1 objects unchanged: `commerce_payment_intents` owner **`postgres`**; `commerce_apply_payment_provider_event` owner **`bomi_payment_owner`**.

### 2.2 RLS origin (definitive)

**Question:** Why is `relrowsecurity = true` on partial `0043` tables when **`033` did not run** and **`0043` contains no `ENABLE ROW LEVEL SECURITY`**?

| Evidence | Finding |
|----------|---------|
| `database/migrations/0043_commerce_payment_connections.sql` | Only `CREATE TABLE` / indexes; **no RLS statements** (`migration_0043_enables_rls: false` via repo parse). |
| Disposable **PostgreSQL 16** (vanilla image), **only `0043` applied** | Both tables: **`rls_on: false`**, **`force_rls: false`**. |
| Hosted staging, same table names | **`rls_on: true`**, **`force_rls: false`**, **no policies**. |
| Hosted `pg_event_trigger` | **`ensure_rls`**, event **`ddl_command_end`**, tags **`CREATE TABLE` / `CREATE TABLE AS` / `SELECT INTO`**, **`evtenabled: O`**. |
| Hosted `public.rls_auto_enable()` | **`SECURITY DEFINER`** event-trigger function; loop runs `ALTER TABLE … ENABLE ROW LEVEL SECURITY` for **`public`** schema new tables. |

**Conclusion:** RLS on the partial connection tables was enabled by **Supabase-hosted DDL automation** (event trigger **`ensure_rls`** invoking **`public.rls_auto_enable`**), triggered when **`0043`** created those tables. It was **not** enabled by BOMI migration SQL and **cannot** be reproduced on stock PostgreSQL 16 without that machinery.

**Evidence file (local):** `.local/sc-pay-int01-rls-origin-investigation.json`  
**Tool:** `scripts/database/sc-pay-int01-rls-origin-investigation-readonly.mjs`

**Implications:**

- **`FORCE RLS` is false** — without policies, owner/`BYPASSRLS` roles are not policy-constrained (there are none).
- Orphan partial tables are **not** INT-01 security posture; **`033`** after R4 establishes FORCE RLS, policies, and secret isolation.
- R3 **DROP** removes platform-RLS noise; R4 re-creates tables and RLS is applied again by Supabase until **`033`** runs.

### 2.3 Probe object

| Property | Value |
|----------|--------|
| Name | `_sc_pay_gate_c_probe` |
| Type | **Ordinary table** (`relkind = r`) |
| Owner | `postgres` |
| Dependencies | **0** |
| Purpose | Debug `CREATE TABLE` from Gate C investigation (not INT-01) |

### 2.4 Dependencies and data

- **0 rows** in partial connection tables.
- **FKs:** only tenant/business/registry + event→connection (internal).
- **No inbound FKs** from WP1 payment tables to partial connection tables.
- **Triggers:** none on partial tables.
- **No other INT-01 artefacts** beyond the two tables and probe.

### 2.5 Migration register

`BOMI-MIGRATION-REGISTER-001.md` reconciled **18 Dec 2026** — `0043`–`0050`, `008`, `033` recorded **applied** on `wadhuazwjgyvdcfceunu` with R3-H/R4-H backup metadata.

---

## 3. Privilege compatibility (R4 migration audit)

Ordered sequence (unchanged from INT-02):

`0043` → `0044` → `0045` → `0046` → `0047` → `0048` → `0049` → **`0050_commerce_payment_webhook_ingress_principal.sql`** → `008_payment_connections.sql` → `033_commerce_payment_connections_rls.sql`

| Check | Result |
|-------|--------|
| R1 `ALTER TABLE … OWNER` removed from `0043`/`0044`/`0046` | **Present** in repo |
| `GRANT CREATE ON SCHEMA public` | **Absent** from INT-01 migrations |
| `CREATE` on **`public`** for `bomi_payment_owner` | **Not required** |
| `008` function **`OWNER TO bomi_payment_owner`** | **Required**; role has **`CREATE` on `bomi`** |
| `033` FORCE RLS, secret deny-all, policies | Executes as **`postgres`** table owner |
| Superuser-only statements | **None** in sequence |
| Webhook / ingest EXECUTE | Constrained via existing WP1 + `0048` seeds |

**R4 sequence includes hardened `008`** (webhook secret ACL + tenant guard) — see §3.1.

---

## 3.1 Security gate — `bomi_payment_owner` BYPASSRLS and DEFINER model

**Assessment date:** `2026-12-18` (read-only hosted + disposable matrices).  
**Hosted evidence:** `.local/sc-pay-payment-owner-security-hosted-2026-12-18T06-48-35-243Z.json`  
**Tool:** `scripts/database/sc-pay-payment-owner-security-hosted-readonly.mjs`

### Intended role configuration (source of truth: `0037`, not staging alone)

| Role | `0037` intent | Hosted staging (`wadhuazwjgyvdcfceunu`) |
|------|----------------|----------------------------------------|
| `bomi_payment_owner` | `NOLOGIN`, `NOSUPERUSER`, `NOINHERIT`, **`BYPASSRLS` required** (`validate_role_attributes` raises if false) | **Matches** (`rolbypassrls: true`) |
| `bomi_payment_webhook` | `NOLOGIN`, `NOBYPASSRLS` | **Matches** (`rolbypassrls: false`) |
| `bomi_app` | Application pool role (separate migration path) | `rolbypassrls: false` |

`0037` grants: `USAGE, CREATE` on **`bomi`**; **`USAGE` only** on **`public`** (no `CREATE` on `public`).  
`0041`: historical grant — **`0050` revokes `bomi_payment_webhook` from `bomi_app`**. Webhook HTTP uses **`bomi_payment_webhook_login`** + `DATABASE_URL_PAYMENT_WEBHOOK` (no fallback to app pool).  
`REVOKE bomi_payment_owner FROM bomi_payment_webhook` (`0037`).

**Conclusion on BYPASSRLS:** Hosted `bomi_payment_owner.rolbypassrls = true` is **intentional**, not accidental drift. Disabling it without new `bomi_payment_owner` RLS policies on **FORCE RLS** tables (registry, secrets) **breaks** DEFINER paths (disposable: `commerce_payment_provider_is_active` / `commerce_create_payment_connection` fail after `NOBYPASSRLS`). **Do not disable on staging** as part of R3/R4.

### Why BYPASSRLS is part of the design

- **`commerce_payment_provider_registry`**: `FORCE RLS`, policy for **`bomi_app`** only — DEFINER owner must read registry without a matching policy.
- **`commerce_business_payment_connection_secret`**: `FORCE RLS`, **no policy** (deny-all for `bomi_app`) — credential reads occur only inside **`bomi_payment_owner`** DEFINER functions.
- Tenant isolation for **`bomi_app`** relies on **RLS + policies** (`032`, `033`, `0042`), not on RLS constraining the DEFINER owner.

### Hosted role snapshot (2026-12-18T06:48:33Z)

| Role | super | bypassrls | inherit | login | Notes |
|------|-------|-----------|---------|-------|-------|
| `postgres` | false | true | true | true | Supabase admin |
| `bomi_payment_owner` | false | **true** | false | false | Payment DEFINER owner |
| `bomi_app` | false | false | false | false | **Must not** be member of `bomi_payment_webhook` after `0050` |
| `bomi_payment_webhook_login` | false | false | false | **true** (owner-provisioned) | Member of `bomi_payment_webhook` **only** |
| `bomi_payment_webhook` | false | false | false | false | Webhook ingest role |

### SECURITY DEFINER inventory (payment-related, `bomi` schema)

| Function | Owner | `search_path` | Primary callers | Tenant / object guards |
|----------|-------|-------------|-----------------|-------------------------|
| `commerce_apply_payment_provider_event` | `bomi_payment_owner` | `pg_catalog` | `bomi_app`, `bomi_payment_webhook` | Resolves intent by provider reference; sets `bomi.tenant_id` from intent row |
| `commerce_create_payment_intent` | `bomi_payment_owner` | `pg_catalog` | `bomi_app` | Order + storefront context; operator assert |
| `commerce_configure_storefront_payment` | `bomi_payment_owner` | `pg_catalog` | `bomi_app` | Storefront + operator assert |
| `commerce_create_payment_connection` | `bomi_payment_owner` | `pg_catalog` | `bomi_app` | `bomi.tenant_id` + `payment_connection_assert` |
| `commerce_store_payment_connection_secret` | `bomi_payment_owner` | `pg_catalog` | `bomi_app` | Connection `tenant_id` match + assert |
| `commerce_link_storefront_payment_connection` | `bomi_payment_owner` | `pg_catalog` | `bomi_app` | Storefront + connection same business/tenant |
| `commerce_revoke_payment_connection` | `bomi_payment_owner` | `pg_catalog` | `bomi_app` | Connection `tenant_id` match |
| `commerce_payment_webhook_resolve_intent` | `bomi_payment_owner` | `pg_catalog` | **`bomi_payment_webhook` only** | Provider + reference (global); **not** callable from `bomi_app` |
| `commerce_payment_webhook_secret_payloads` | `bomi_payment_owner` | `pg_catalog` | **`bomi_payment_webhook` only** | **4-arg** resolve binding; **`session_user`** must be webhook ingress (member of `bomi_payment_webhook`, **not** `bomi_app`/`bomi_login`) |
| `commerce_public_cod_allowed` | `bomi_payment_owner` | `pg_catalog` | `bomi_app` | Storefront `id` + `bomi.current_tenant_id()` |
| `payment_operator_assert` / `payment_connection_assert` | `bomi_payment_owner` | `pg_catalog` | Internal / `bomi_app` | Permission + business scope |
| `commerce_payment_provider_is_active` | `bomi_payment_owner` | `pg_catalog` | Internal | Registry read (DEFINER + BYPASSRLS) |

INVOKER helpers (`payment_intent_transition_allowed`, registry capability SQL) are owned by `bomi_payment_owner` but execute with invoker rights.

### Finding and remediation — webhook secret authorization vs compromised `bomi_app`

| Issue | Adversarial evidence | Fix |
|-------|---------------------|-----|
| **Pre-fix: NOT SAFE** — resolve binding + `bomi.tenant_id` are **not** an authorization boundary for a compromised app pool session | With `0041` + app pool: attacker learns tenant B’s **valid** `provider_reference`, calls `resolve_intent` as `bomi_app`, `SET LOCAL ROLE bomi_payment_webhook`, forges **`bomi.tenant_id`** (caller-writable GUC) or leaves it unset → **`secret_payloads` returns ciphertext** (`pnpm test:sc-pay-webhook-secret-adversarial-disposable` reproduces on pre-`0050` design) | **`0050`:** `REVOKE bomi_payment_webhook FROM bomi_app`; owner-provisioned **`bomi_payment_webhook_login`** (member of `bomi_payment_webhook` only) |
| **App pool must not assume webhook role** | `pg_has_role('bomi_app','bomi_payment_webhook','MEMBER')` must be **false** after `0050` | Nest **`PaymentWebhookRequestRunner`** uses **`DATABASE_URL_PAYMENT_WEBHOOK` only** (no fallback to `DATABASE_URL_APP`) |
| **DEFINER must distinguish ingress from app** | `session_user` membership guard in `008` `secret_payloads` | `session_user` ∈ `bomi_payment_webhook`, ∉ `bomi_app` / `bomi_login` |
| **Resolve must not be app-callable** | `bomi_app` could map reference → `connection_id` without HTTP | `REVOKE EXECUTE` on `resolve_intent` from `bomi_app` |

**Verdict (post-fix):** **Safe against a compromised application database session** when hosted has applied `0050` + hardened `008`, `bomi_payment_webhook_login` exists, and Render/env sets **`DATABASE_URL_PAYMENT_WEBHOOK`**.

**Owner requirements (hosted, separate from R4-H SQL transaction):** create **`bomi_payment_webhook_login`** (LOGIN, `NOINHERIT`, member of **`bomi_payment_webhook` only**); wire pool URL to Nest; verify Gate D SQL (`app_member_of_webhook_role = false`, `app_can_exec_resolve_intent = false`).

**Rollback:** revert R4 transaction (drops `0050` effects only if rolled back with migration); re-granting `bomi_payment_webhook` to `bomi_app` restores old behaviour but **re-opens** secret escalation — do not rollback `0050` without disabling payment webhooks.

**Evidence:** `.local/sc-pay-webhook-secret-adversarial.json` — `all_ok: true` after fix.

### Tenant-isolation disposable evidence

| Suite | Result |
|-------|--------|
| `pnpm test:sc-pay-webhook-secret-adversarial-disposable` | **`all_ok: true`** (foreign reference + forged tenant GUC) |
| `pnpm test:sc-pay-conn-disposable` | **14/14** (compromised app **cannot SET ROLE** webhook) |
| `pnpm test:sc-pay-bypassrls-isolation-disposable` | **`all_ok: true`** (BYPASSRLS on vs `NOBYPASSRLS` impact) |
| `pnpm test:sc-pay-int01r-residual-disposable` | **11/11** |
| `pnpm test:sc-pay-wp1-disposable` | **37/37** |
| `pnpm test:sc-pay-int01-r3r4-rehearsal` | **3/3 scenarios** |

Report: `.local/sc-pay-bypassrls-isolation-report.json`

### BYPASSRLS blocker assessment for R3-H / R4-H

| Question | Answer |
|----------|--------|
| Is hosted BYPASSRLS a tenant-isolation blocker? | **No**, with `0050` ingress split + hardened `008` (not merely resolve binding on app pool). |
| Must BYPASSRLS be disabled before R3/R4? | **No** — would break INT-01 without replacement policies. |
| Extra hosted approval for role attributes? | **None** — staging matches `0037`. |

---

## 4. R3 — hosted cleanup (audit)

### 4.1 Objects removable (and only these)

| Object | Notes |
|--------|--------|
| `public.commerce_business_payment_connection_event` | Drop **before** connection (FK) |
| `public.commerce_business_payment_connection` | Partial `0043` only |
| `public._sc_pay_gate_c_probe` | Debug artefact |

**Cannot remove / must remain:** all WP1/WP2 commerce payment objects (`commerce_payment_intents`, provider registry, apply function, etc.). Script **raises** if `commerce_payment_intents` is missing.

### 4.2 Safety properties ([`sc-pay-int01-r3-cleanup-staging.sql`](../../../scripts/database/sc-pay-int01-r3-cleanup-staging.sql))

| Property | Assessment |
|----------|------------|
| Single transaction | **Yes** (`BEGIN`; operator **`COMMIT`** after review) |
| Fail-closed preconditions | **Yes** — non-zero rows; secret table; INT-01 functions; `connection_id` column |
| Empty partial tables | **Verified** hosted 2026-12-18 |
| WP1 guard | **Yes** — post-drop `commerce_payment_intents` must exist |
| Post-drop assertions | **Yes** — partial objects + probe must be gone |
| Rollback | **`ROLLBACK`** before `COMMIT` → no change |
| WP1/WP2 accidental drop | **No** — only three named tables |

**R3 cleanup script checksum:** `35dbf2e8cae385e0d1287f1d9c64fb408d7132f52907a3f160e78074f5eb3092`

### 4.3 R3-H execution sequence (hosted — **not authorized by this package**)

1. Confirm Gate A backup or take **new** logical backup if staging changed materially since `20261218T050703Z`.
2. Run read-only [`sc-pay-int01-r3-pre-cleanup-readonly.sql`](../../../scripts/database/sc-pay-int01-r3-pre-cleanup-readonly.sql); compare to §2.
3. Optional: re-run `sc-pay-int01-hosted-full-inventory-readonly.mjs`.
4. Open SQL editor / `psql` as **`DATABASE_ADMIN_URL`** (session mode, pooler port **5432**).
5. Run **entire** [`sc-pay-int01-r3-cleanup-staging.sql`](../../../scripts/database/sc-pay-int01-r3-cleanup-staging.sql).
6. If pre/post `DO` blocks pass, **`COMMIT`**; else **`ROLLBACK`**.
7. Re-run pre-cleanup read-only SQL — expect **no** partial objects.

### 4.4 Recovery / abort

| Condition | Action |
|-----------|--------|
| Precondition `RAISE` | **`ROLLBACK`**; fix drift or escalate |
| After `COMMIT`, wrong outcome | Restore from backup (Supabase Free — **no PITR**) |
| Inventory ≠ §2 | **Do not** run cleanup |

---

## 5. R4 — hosted migration (audit)

### 5.1 Preconditions

1. **R3-H** committed successfully (or inventory proves already clean).
2. Backup current or owner accepts Gate A backup + no material writes.
3. Repo at package commit SHA (checksums §5.2).
4. [`sc-pay-int01-hosted-preflight-readonly.sql`](../../../scripts/database/sc-pay-int01-hosted-preflight-readonly.sql) — INT-01 absent, WP1 present.
5. `DATABASE_ADMIN_URL` session mode; `HOSTED_EXECUTION_APPROVED=1` for automation scripts only when separately authorized.

### 5.2 Apply order and checksums (R1 + this package)

| # | File | SHA-256 |
|---|------|---------|
| 1 | `database/migrations/0043_commerce_payment_connections.sql` | `7d485374e66f5b70668eae40133513c8f5865b41210c13867e9668ea6ee6c154` |
| 2 | `database/migrations/0044_commerce_payment_connection_secrets.sql` | `e89bf321af3cd698a0180142805c037abdffd38891965dae77ae85ea4f33f78f` |
| 3 | `database/migrations/0045_commerce_payment_intents_connection.sql` | `da231b50ed2196009777f35fa9ad2d2251fcb5726f6ba5efad3b532161ef904c` |
| 4 | `database/migrations/0046_commerce_payment_policy_and_methods.sql` | `c2ea7851c1fff5cd7898f691e1e339c657e39780eaebcaa8114dfe49dce09ea6` |
| 5 | `database/migrations/0047_commerce_payment_enablements_connection.sql` | `7df916d101ab19dfb31b23e8d9ebf218754aca7f8757bd3ee13441353e0392bb` |
| 6 | `database/migrations/0048_commerce_payment_int01_permissions.sql` | `9b02dfef7349b26c77b1df5525ba9357246e8d60ac458ae5caf0161bf87ad62c` |
| 7 | `database/migrations/0049_commerce_payment_late_success_apply_result.sql` | `33fa98017ee7b7afe7dbca85d6e6ff8c70777c1efcbe3f36e5d4970e1ec86bd6` |
| 8 | `database/migrations/0050_commerce_payment_webhook_ingress_principal.sql` | `a6be2864c0182cbe3c2ab8323a557baab2efb1492fb9d67c2a0420196b5a3813` |
| 9 | `database/functions/008_payment_connections.sql` | `d76de31fc7102a0de838c602b513043955fc922981703b8f32387f3c66e6b521` |
| 10 | `database/policies/033_commerce_payment_connections_rls.sql` | `7b2a4cfd0d1da0119639ec6c42112840115c574bb22ac05cea82043e9c3b1627` |

### 5.3 R4-H execution sequence (hosted — **not authorized by this package**)

1. Verify checksums of local files against §5.2.
2. Run Gate B preflight (INT-02 package) / [`sc-pay-int01-hosted-preflight-readonly.sql`](../../../scripts/database/sc-pay-int01-hosted-preflight-readonly.sql).
3. **`BEGIN;`**
4. Apply files **in order** (§5.2), no WP1 re-apply.
5. In-transaction smoke checks from INT-02 activation package (functions exist, secret FORCE RLS, etc.).
6. **`COMMIT`** on success; **`ROLLBACK`** on any failure.
7. **Do not** update migration register until Gate D PASS (separate authorization).

### 5.4 Post-apply verification (Gate D — separate authorization)

[`scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql`](../../../scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql)

**Register:** `0043`–`0050`, `008`, `033` recorded **applied** in `BOMI-MIGRATION-REGISTER-001.md` (documentation reconciliation 18 Dec 2026). Hosted webhook **ingress** verification remains separate (W1/W2/Gate D script).

---

## 6. Backup requirements

| Requirement | Detail |
|-------------|--------|
| **Minimum** | Logical backup before R3-H if no newer backup since Gate A |
| **Gate A artefact** | `.local/backups/bomi-staging-pre-sc-pay-int01-20261218T050703Z.dump` |
| **Restore** | Full DB restore only; **no PITR** on current staging tier |
| **Limitation** | Partial state is small; restore is still the safe recovery for mistaken R3/R4 |

---

## 7. Disposable rehearsal evidence (local)

**Command:** `pnpm test:sc-pay-int01-r3r4-rehearsal`  
**Report (local):** `.local/sc-pay-int01-r3r4-rehearsal-report.json`  
**Last run:** `2026-12-18` preparation mandate — **`all_ok: true`** (re-run: `pnpm test:sc-pay-int01-r3r4-rehearsal`)

| Scenario | Description | Result |
|----------|-------------|--------|
| **1** | WP2 baseline + full INT-01 + verify | **PASS** |
| **2** | Partial `0043` + Supabase-like RLS + probe → R3 cleanup → full INT-01 | **PASS** (`partial_gone`, `wp1_intents_remain`) |
| **3** | Full INT-01 in one transaction → **`ROLLBACK`** → WP1 intact, INT-01 absent | **PASS** |

Verify checks: INT-01 tables + secret **FORCE RLS**; `late_success_review` CHECK; `commerce_public_cod_allowed`; `public` table owners **`postgres`**; `bomi_app` **0** SELECT on secret.

### Regression / security (local)

| Suite | Result |
|-------|--------|
| `pnpm test:sc-pay-webhook-secret-adversarial-disposable` | **all_ok** |
| `pnpm test:sc-pay-conn-disposable` | **14/14** |
| `pnpm test:sc-pay-wp2-webhook-role-disposable` | **4/4** |
| `pnpm test:sc-pay-bypassrls-isolation-disposable` | **all_ok** |
| `pnpm test:sc-pay-int01r-residual-disposable` | **11/11** |
| `pnpm test:sc-pay-wp1-disposable` | **37/37** |
| `pnpm test:sc-pay-wp2-http-disposable` | **10/10** |
| `pnpm test:sc-pay-int01r-http-disposable` | **7/10** (COD baseline; see activation record 002) |

**COD HTTP baseline (does not block R3/R4/W gates):** In `apps/server/test/sc-pay-int01r-residual-http-database.spec.ts`, **three** tests in **`R2 rejects COD order…`**, **`R2 allows COD when…`**, **`R2 rejects COD when storefront restricts…`** expect **409/201** but receive **400** (consent/policy fixture path). **Unrelated** to `DATABASE_URL_PAYMENT_WEBHOOK` or webhook secret authorization. **Do not weaken consent validation.**

---

## 8. Known limitations and residual risks

| Risk | Mitigation |
|------|------------|
| Staging drift after inventory timestamp | Re-run inventory + pre-cleanup SQL immediately before R3-H |
| Supabase re-enables RLS on new tables before `033` | Expected; `033` is last in R4 sequence |
| BYPASSRLS misunderstanding | **Intentional per `0037`**; see §3.1 — do not disable on staging for R3/R4 |
| Free-tier backup / no PITR | Mandatory backup before R3/R4 |
| Gate C partial state without R3 | **Do not** run R4 — duplicates / ordering failures |

---

## 9. Supplementary artefacts

| Path | Purpose |
|------|---------|
| `scripts/database/sc-pay-int01-rls-origin-investigation-readonly.mjs` | Hosted + disposable RLS origin evidence |
| `scripts/database/sc-pay-payment-owner-security-hosted-readonly.mjs` | Hosted role + DEFINER inventory |
| `scripts/database/sc-pay-bypassrls-isolation-disposable-test.mjs` | BYPASSRLS on/off isolation matrix |
| `scripts/database/sc-pay-int01-hosted-full-inventory-readonly.mjs` | Hosted inventory collector |
| `scripts/database/sc-pay-int01-r3-pre-cleanup-readonly.sql` | R3 preflight |
| `scripts/database/sc-pay-int01-r3-cleanup-staging.sql` | R3 cleanup (**executed R3-H** 18 Dec 2026) |
| `scripts/database/sc-pay-int01-r3-r4-disposable-rehearsal.mjs` | Scenarios 1–3 |
| `scripts/database/sc-pay-int01-hosted-preflight-readonly.sql` | R4 preflight |
| `scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql` | Gate D |

---

## 10. Owner authorization decisions (explicit, separable)

**Approving one row does not authorize any other row.** Full gate text: [INT-01 hosted activation owner decision record 002](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-HOSTED-ACTIVATION-OWNER-DECISION-RECORD-002.md).

| ID | Verdict (prep) | Owner authorization summary | Prerequisites |
|----|----------------|----------------------------|---------------|
| **R3-H** | **COMPLETE** | Partial-object cleanup at checksum `35dbf2e8…` | Evidence: execution doc §2 |
| **R4-H** | **COMPLETE** | Transactional apply at checksums §5.2 (`0050` before `008`) at `c6d5070…` | Second txn COMMIT; first ROLLBACK documented |
| **D** | **Admin SQL complete** / **ingress verify pending** | Read-only post-apply + register reconciled; `sc-pay-int01-gate-d-webhook-ingress-verify.mjs` not run | **W1 + W2** for ingress script |
| **W1** | **NOT AUTHORIZED** (exec) | Create `bomi_payment_webhook_login` least-privilege | Separate owner approval |
| **W2** | **NOT AUTHORIZED** (exec) | Set `DATABASE_URL_PAYMENT_WEBHOOK` on `bomi-api-staging` | **W1** |
| **W3** | **BLOCKED** until W1+W2+Gate D ingress | E2E ingress verification | Gate D ingress PASS |

**Not authorized by any row above:** Hosted execution without explicit approval, Render secret values in repo, provider webhooks/charges, WP7, production.

INT-02 **Gate C** must be re-signed for **R4-H** at checksums §5.2 (includes `0050`).

---

## 11. Boundaries (documentation reconciliation)

Historical preparation mandated **no** hosted DDL until owner authorization; **R3-H/R4-H executed 18 Dec 2026** per separate mandates. This package text remains the checksum and sequence authority. **W1/W2/ingress/W3** still require separate authorization. `DSams Oven & Table/` and `zList/` untouched.
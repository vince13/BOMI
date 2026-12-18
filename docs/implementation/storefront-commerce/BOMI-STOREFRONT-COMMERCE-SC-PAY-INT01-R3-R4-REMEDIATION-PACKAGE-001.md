# SC-PAY INT-01 — R3/R4 consolidated remediation package 001

**Status:** EXECUTION-READY (independent validation complete); **hosted R3/R4 NOT executed**  
**Package verification baseline (starting committed HEAD for this mandate):** `895435c71910c684f6f6d1314b98d08993ea5e63`  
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
| **Hosted INT-01** | **Partial** — `0043` tables + debug probe only; **no** `0044`–`033`, **no** INT-01 functions. |
| **RLS on partial tables** | **Supabase platform** (`ensure_rls` / `public.rls_auto_enable`), **not** BOMI `0043` or `033`. |
| **R3 cleanup** | Audited; disposable **Scenario 2** PASS; **not run on hosted**. |
| **R4 migrate** | Sequence audited at R1 checksums; Scenarios **1–3** PASS disposable; **not run on hosted**. |
| **Blockers** | None for migration privileges after R1; **R3 required** before R4 on current staging. |

---

## 2. Hosted state inventory (read-only)

**Latest collected:** `2026-12-18T06:27:24.853Z` UTC  
**Evidence (local, not committed):** `.local/sc-pay-int01-hosted-full-inventory-2026-12-18T06-27-24-853Z.json`  
**Prior snapshot (same mandate):** `2026-12-18T05:17:37Z` — **no material object drift** (row counts, policies, partial object set unchanged).  
**Tool:** `scripts/database/sc-pay-int01-hosted-full-inventory-readonly.mjs`

### 2.1 Objects present

| Object | Kind | Owner | Rows | RLS on | FORCE RLS | Policies |
|--------|------|-------|------|--------|-----------|----------|
| `commerce_business_payment_connection` | table | `postgres` | **0** | **true** | **false** | **none** |
| `commerce_business_payment_connection_event` | table | `postgres` | **0** | **true** | **false** | **none** |
| `_sc_pay_gate_c_probe` | table | `postgres` | n/a | **true** | **false** | **none** |
| `commerce_business_payment_connection_secret` | — | — | — | — | — | **absent** |
| INT-01 functions (`commerce_public_cod_allowed`, etc.) | — | — | — | — | — | **absent** |
| `commerce_payment_intents.connection_id` | column | — | — | — | — | **absent** |
| `enablements.connection_id` | column | — | — | — | — | **absent** |
| `0049` `late_success_review` in CHECK | — | — | — | — | — | **absent** (pre-0049 CHECK) |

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

`BOMI-MIGRATION-REGISTER-001.md` still lists **no** `0043`–`033` applied — consistent with failed Gate C (register not updated on hosted).

---

## 3. Privilege compatibility (R4 migration audit)

Ordered sequence (unchanged from INT-02):

`0043` → `0044` → `0045` → `0046` → `0047` → `0048` → `0049` → `008_payment_connections.sql` → `033_commerce_payment_connections_rls.sql`

| Check | Result |
|-------|--------|
| R1 `ALTER TABLE … OWNER` removed from `0043`/`0044`/`0046` | **Present** in repo |
| `GRANT CREATE ON SCHEMA public` | **Absent** from INT-01 migrations |
| `CREATE` on **`public`** for `bomi_payment_owner` | **Not required** |
| `008` function **`OWNER TO bomi_payment_owner`** | **Required**; role has **`CREATE` on `bomi`** |
| `033` FORCE RLS, secret deny-all, policies | Executes as **`postgres`** table owner |
| Superuser-only statements | **None** in sequence |
| Webhook / ingest EXECUTE | Constrained via existing WP1 + `0048` seeds |

**No migration edits required** beyond committed R1.

**Hosted nuance:** `bomi_payment_owner` has `rolbypassrls = true` on staging (0037 disposable expected false) — pre-existing drift; does not block R4 DDL.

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
| 8 | `database/functions/008_payment_connections.sql` | `022e93e19764d5ff52a01451890c6536ca1f34c2e82e94d3a3f21d99a68c6d3b` |
| 9 | `database/policies/033_commerce_payment_connections_rls.sql` | `7b2a4cfd0d1da0119639ec6c42112840115c574bb22ac05cea82043e9c3b1627` |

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

Register proposal: add `0043`–`0049`, `008`, `033` as **applied** only after Gate D PASS and owner commits register change.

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
**Last run:** `2026-12-18T06:36:43Z` — **`all_ok: true`**

| Scenario | Description | Result |
|----------|-------------|--------|
| **1** | WP2 baseline + full INT-01 + verify | **PASS** |
| **2** | Partial `0043` + Supabase-like RLS + probe → R3 cleanup → full INT-01 | **PASS** (`partial_gone`, `wp1_intents_remain`) |
| **3** | Full INT-01 in one transaction → **`ROLLBACK`** → WP1 intact, INT-01 absent | **PASS** |

Verify checks: INT-01 tables + secret **FORCE RLS**; `late_success_review` CHECK; `commerce_public_cod_allowed`; `public` table owners **`postgres`**; `bomi_app` **0** SELECT on secret.

### Regression / security (local)

| Suite | Result |
|-------|--------|
| `pnpm test:sc-pay-conn-disposable` | **12/12** |
| `pnpm test:sc-pay-int01r-residual-disposable` | **11/11** |
| `pnpm test:sc-pay-wp1-disposable` | **37/37** |
| `pnpm test:sc-pay-int01r-http-disposable` | **7/10** (pre-existing; see below) |

**COD HTTP (out of R3/R4 scope):** same **3** R2 COD tests fail with **400** *inactive consent policy* on baseline and R1 — fixture mismatch, not migration regression. **Do not weaken consent validation.**

---

## 8. Known limitations and residual risks

| Risk | Mitigation |
|------|------------|
| Staging drift after inventory timestamp | Re-run inventory + pre-cleanup SQL immediately before R3-H |
| Supabase re-enables RLS on new tables before `033` | Expected; `033` is last in R4 sequence |
| `bomi_payment_owner.rolbypassrls` on staging | Documented; review in hardening, not R4 blocker |
| Free-tier backup / no PITR | Mandatory backup before R3/R4 |
| Gate C partial state without R3 | **Do not** run R4 — duplicates / ordering failures |

---

## 9. Supplementary artefacts

| Path | Purpose |
|------|---------|
| `scripts/database/sc-pay-int01-rls-origin-investigation-readonly.mjs` | Hosted + disposable RLS origin evidence |
| `scripts/database/sc-pay-int01-hosted-full-inventory-readonly.mjs` | Hosted inventory collector |
| `scripts/database/sc-pay-int01-r3-pre-cleanup-readonly.sql` | R3 preflight |
| `scripts/database/sc-pay-int01-r3-cleanup-staging.sql` | R3 cleanup (**NOT EXECUTED on hosted**) |
| `scripts/database/sc-pay-int01-r3-r4-disposable-rehearsal.mjs` | Scenarios 1–3 |
| `scripts/database/sc-pay-int01-hosted-preflight-readonly.sql` | R4 preflight |
| `scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql` | Gate D |

---

## 10. Owner authorization decisions (explicit, separable)

**Approving one row does not authorize any other row.**

| ID | Owner authorization language (record in decision log when approving) | Prerequisites |
|----|------------------------------------------------------------------------|---------------|
| **R3-H** | *“I authorize execution of `sc-pay-int01-r3-cleanup-staging.sql` on Supabase staging `wadhuazwjgyvdcfceunu` after inventory matches package §2 and pre-cleanup read-only SQL passes.”* | §2 match; backup acceptable |
| **R4-H** | *“I authorize a single transactional apply of INT-01 migrations at checksums §5.2 on `wadhuazwjgyvdcfceunu`, excluding WP1 re-apply, with COMMIT only if in-transaction checks pass.”* | **R3-H** complete; preflight PASS; checksums verified |
| **D** | *“I authorize hosted post-apply read-only verification (`sc-pay-int01-hosted-post-verify-readonly.sql`) and, if PASS, commit to repo the migration register update listing `0043`–`0049`, `008`, `033` as applied on staging.”* | **R4-H** COMMIT success |

**Not authorized by R3-H / R4-H / D:** Render/Vercel deploy, provider credentials, webhook registration, WP7 sandbox, production, refund/transfer operations.

INT-02 owner record **Gate C** should be re-signed for **R4-H** at checksums §5.2.

---

## 11. Boundaries respected (this mandate)

- **No** hosted DDL/DML for R3/R4.
- **No** migration register update on hosted.
- **No** push to remote (unless owner later directs).
- `DSams Oven & Table/` and `zList/` untouched.
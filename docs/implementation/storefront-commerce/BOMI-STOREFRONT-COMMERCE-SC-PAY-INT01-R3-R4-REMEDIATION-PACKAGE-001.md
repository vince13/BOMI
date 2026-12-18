# SC-PAY INT-01 — R3/R4 consolidated remediation package 001

**Status:** EXECUTION-READY (local validation complete); **hosted R3/R4 NOT executed**  
**Repository baseline:** `5853811d3e880ffa89f19b82e43a135bf112cd29` (R1 ownership correction included)  
**Staging project:** `wadhuazwjgyvdcfceunu`  
**Gate A backup (pre–first Gate C):** `.local/backups/bomi-staging-pre-sc-pay-int01-20261218T050703Z.dump`  
**Backup SHA-256:** `b859373ad470e1365e7b064260bc8f2341cb41a553be77b26bcdfe6d4592fca6`

**Related:** [R1 completion](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R1-MIGRATION-OWNERSHIP-COMPLETION-REPORT-001.md), [Gate C assessment](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-GATE-C-REMEDIATION-PLAN-001.md), [INT-02 activation](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-02-HOSTED-STAGING-ACTIVATION-PACKAGE-001.md), [Owner gates A–I](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-02-OWNER-DECISION-RECORD-001.md)

---

## 1. Executive summary

| Item | State |
|------|--------|
| **R1** | Committed — `public` INT-01 tables stay **`postgres` owned**; `bomi` DEFINER functions **`bomi_payment_owner`**. |
| **Hosted INT-01** | **Partial** — `0043` tables + debug probe only; **no** `0044`–`033`, **no** INT-01 functions. |
| **R3 cleanup** | Script validated in disposable **Scenario 2**; **not run on hosted**. |
| **R4 migrate** | Full sequence validated disposable **Scenario 1** + post-cleanup; checksums in §7. |
| **Blockers** | None for migration privileges after R1; **R3 required** before R4 on current staging. |

---

## 2. Hosted state inventory (read-only)

**Collected:** `2026-12-18T05:17:37Z` UTC  
**Evidence:** `.local/sc-pay-int01-hosted-full-inventory-2026-12-18T06-17-35-323Z.json`  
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

### 2.2 RLS discrepancy (definitive explanation)

Migration **`033` did not run.** Partial tables still show **`relrowsecurity = true`** with **zero policies**.

**Cause:** Supabase staging enables **RLS on new `public` tables by platform default** when created through the Postgres role (documented Supabase behavior: RLS enabled on public schema tables without BOMI `ENABLE ROW LEVEL SECURITY` statements). This is **not** from BOMI `0043` SQL (which does not enable RLS).

**Implications:**

- **`FORCE RLS` is false** — table owner / `BYPASSRLS` roles are not constrained by policies (there are none).
- **`bomi_app` has no policies** on these tables — access is already blocked in practice for normal app paths; objects are **orphan schema noise**, not INT-01 security posture.
- After **R3 DROP**, R4 apply + **`033`** establishes intended FORCE RLS and policies.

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
- **No other INT-01 artefacts** detected beyond the two tables and probe.

### 2.5 Migration register

`BOMI-MIGRATION-REGISTER-001.md` still lists **no** `0043`–`033` applied — consistent with failed Gate C (register not updated).

---

## 3. Privilege compatibility (post-R1 audit)

Sequence at `5853811`:

`0043` → `0044` → `0045` → `0046` → `0047` → `0048` → `0049` → `008_payment_connections.sql` → `033_commerce_payment_connections_rls.sql`

| Stage | Hosted risk (non-superuser `postgres`) | Notes |
|-------|----------------------------------------|-------|
| `0043`–`0046` CREATE | **Low** | Tables remain `postgres` owned (R1) |
| `0045`/`0047` ALTER ADD COLUMN/FK | **Low** | Owner `postgres` on parent tables |
| `0048` permission seeds | **Low** | Idempotent inserts |
| `0049` CHECK replace | **Low** | On existing WP1 table |
| `008` CREATE OR REPLACE + GRANT + ALTER FUNCTION OWNER | **Low** | `bomi_payment_owner` has **CREATE** on **`bomi`** |
| `033` REVOKE/GRANT/RLS/policies | **Low** | Executed as `postgres` table owner |

**No additional migration edits required** beyond committed R1.

**Explicitly not required:** `GRANT CREATE ON SCHEMA public TO bomi_payment_owner`.

**Hosted nuance:** `bomi_payment_owner` has `rolbypassrls = true` on staging (0037 disposable expected false) — pre-existing drift; does not block R4 DDL.

---

## 4. R3 — hosted cleanup

### 4.1 Preconditions (read-only)

Run: [`scripts/database/sc-pay-int01-r3-pre-cleanup-readonly.sql`](../../../scripts/database/sc-pay-int01-r3-pre-cleanup-readonly.sql)

Must match §2 before executing cleanup SQL.

### 4.2 Cleanup SQL (**NOT EXECUTED on hosted**)

[`scripts/database/sc-pay-int01-r3-cleanup-staging.sql`](../../../scripts/database/sc-pay-int01-r3-cleanup-staging.sql)

**Safety properties:**

- Single transaction; **fail-closed** `DO` blocks if row counts > 0, secret table exists, INT-01 functions exist, or `connection_id` column exists.
- Drops only: `commerce_business_payment_connection_event`, `commerce_business_payment_connection`, `_sc_pay_gate_c_probe` (dependency order).
- Post-drop verification inside transaction.
- Operator must `COMMIT` after review (file leaves commit explicit for hosted).

### 4.3 Recovery

- Failed cleanup: `ROLLBACK` — no change.
- After mistaken commit: full DB restore from backup (Supabase Free — **no PITR**).
- New backup recommended immediately before R3 if staging changed since Gate A.

### 4.4 Disposable rehearsal

`node scripts/database/sc-pay-int01-r3-r4-disposable-rehearsal.mjs` — **Scenario 2 PASS** (partial `0043` + probe → R3 cleanup → full INT-01 apply → verify).

---

## 5. R4 — hosted migration application

### 5.1 Preconditions

1. **R3** committed successfully (or inventory proves already clean).
2. Fresh backup or owner acceptance of prior backup + no material writes.
3. Repo at **`5853811…`** or successor containing R1.
4. [`sc-pay-int01-hosted-preflight-readonly.sql`](../../../scripts/database/sc-pay-int01-hosted-preflight-readonly.sql) — expect INT-01 absent, WP1 present.
5. `DATABASE_ADMIN_URL` session mode (port **5432** pooler), `HOSTED_EXECUTION_APPROVED=1`.

### 5.2 Apply order and checksums (git `5853811`)

| # | File | SHA-256 |
|---|------|---------|
| 1 | `0043_commerce_payment_connections.sql` | `7d485374e66f5b70668eae40133513c8f5865b41210c13867e9668ea6ee6c154` |
| 2 | `0044_commerce_payment_connection_secrets.sql` | `e89bf321af3cd698a0180142805c037abdffd38891965dae77ae85ea4f33f78f` |
| 3 | `0045_commerce_payment_intents_connection.sql` | `da231b50ed2196009777f35fa9ad2d2251fcb5726f6ba5efad3b532161ef904c` |
| 4 | `0046_commerce_payment_policy_and_methods.sql` | `c2ea7851c1fff5cd7898f691e1e339c657e39780eaebcaa8114dfe49dce09ea6` |
| 5 | `0047_commerce_payment_enablements_connection.sql` | `7df916d101ab19dfb31b23e8d9ebf218754aca7f8757bd3ee13441353e0392bb` |
| 6 | `0048_commerce_payment_int01_permissions.sql` | `9b02dfef7349b26c77b1df5525ba9357246e8d60ac458ae5caf0161bf87ad62c` |
| 7 | `0049_commerce_payment_late_success_apply_result.sql` | `33fa98017ee7b7afe7dbca85d6e6ff8c70777c1efcbe3f36e5d4970e1ec86bd6` |
| 8 | `008_payment_connections.sql` | `022e93e19764d5ff52a01451890c6536ca1f34c2e82e94d3a3f21d99a68c6d3b` |
| 9 | `033_commerce_payment_connections_rls.sql` | `7b2a4cfd0d1da0119639ec6c42112840115c574bb22ac05cea82043e9c3b1627` |

**Procedure:** One `BEGIN` … apply files in order … in-transaction smoke checks (from INT-02 package) … `COMMIT` or `ROLLBACK`. Do not reapply WP1–`0042`.

### 5.3 Post-apply verification (Gate D — separate approval)

[`scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql`](../../../scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql)

Proposal for register (do **not** apply without owner doc commit):

- Add rows for `0043`–`0049`, `008`, `033` as **applied** only after Gate D PASS.

---

## 6. Security and regression evidence (local)

| Suite | Result |
|-------|--------|
| `sc-pay-int01-r3-r4-disposable-rehearsal.mjs` Scenario 1 (clean install) | **PASS** |
| `sc-pay-int01-r3-r4-disposable-rehearsal.mjs` Scenario 2 (partial → R3 → R4) | **PASS** |
| `pnpm test:sc-pay-conn-disposable` | **12/12** |
| `pnpm test:sc-pay-int01r-residual-disposable` | **11/11** |
| `pnpm test:sc-pay-wp1-disposable` | **37/37** |

**Scenario verify checks:** INT-01 tables + secret FORCE RLS; `late_success_review` CHECK; `commerce_public_cod_allowed` present; `public` table owners **`postgres`**; `bomi_app` **0** SELECT grants on secret table.

### COD HTTP failures (pre-existing, out of R3/R4 scope)

| Suite | Result |
|-------|--------|
| `pnpm test:sc-pay-int01r-http-disposable` | **7/10** |

Same **3** R2 COD tests fail on baseline `3b83038` and R1 `5853811`: **400** *inactive consent policy* on `POST /storefront/orders`. Root cause: test helper `activePrivacyPolicyId()` selects tenant-level active privacy; storefront order path validates policy activation for storefront context — **fixture mismatch**, not migration-related. **Do not weaken consent validation** to green the suite.

---

## 7. Owner decisions still required

| ID | Action | Depends on |
|----|--------|------------|
| **R3-H** | Execute hosted cleanup SQL on `wadhuazwjgyvdcfceunu` | Inventory §2 matches pre-cleanup SQL |
| **R4-H** | Execute hosted INT-01 migration transaction | Successful **R3-H** + backup + preflight |
| **D** | Post-apply read-only verification + register proposal | Successful **R4-H** |
| **E** | Disposable regression (optional hosted-adjacent) | **D**; resolve E vs F per owner record |
| **F–I** | Deploy, credentials, Paystack, WP7 | Unchanged — not implied by R3/R4 |

INT-02 owner record **Gate C** should be re-signed for **R4-H** at checksums in §5.2.

---

## 8. Supplementary artefacts

| Path | Purpose |
|------|---------|
| `scripts/database/sc-pay-int01-hosted-full-inventory-readonly.mjs` | Hosted inventory collector |
| `scripts/database/sc-pay-int01-r3-pre-cleanup-readonly.sql` | R3 preflight |
| `scripts/database/sc-pay-int01-r3-cleanup-staging.sql` | R3 cleanup (**NOT EXECUTED**) |
| `scripts/database/sc-pay-int01-r3-r4-disposable-rehearsal.mjs` | Local Scenario 1/2 |
| `scripts/database/sc-pay-int01-hosted-preflight-readonly.sql` | R4 preflight (INT-02) |
| `scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql` | Gate D |

---

## 9. Boundaries respected

- **No** hosted DDL/DML for R3/R4 during this package preparation.
- **No** Render/Vercel, providers, webhooks, WP7, push.
- `DSams Oven & Table/` and `zList/` untouched.
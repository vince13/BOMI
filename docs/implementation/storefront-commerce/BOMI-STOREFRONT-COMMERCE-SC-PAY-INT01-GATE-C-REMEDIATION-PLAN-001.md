# SC-PAY INT-01 Gate C failure — remediation plan 001

**Status:** ASSESSMENT ONLY — **no hosted changes executed**  
**Repository baseline:** `3b830380e86c6a14be6d85aa25624e27c85124b0`  
**Staging project:** `wadhuazwjgyvdcfceunu`  
**Gate A backup:** `.local/backups/bomi-staging-pre-sc-pay-int01-20261218T050703Z.dump`  
**Backup SHA-256:** `b859373ad470e1365e7b064260bc8f2341cb41a553be77b26bcdfe6d4592fca6`  
**Authority:** [INT-02 activation package](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-02-HOSTED-STAGING-ACTIVATION-PACKAGE-001.md), [Gate C owner decision record](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-02-OWNER-DECISION-RECORD-001.md)

---

## 1. Confirmed failure analysis

### What failed

During authorized Gate C, the first transactional apply executed `database/migrations/0043_commerce_payment_connections.sql` inside `BEGIN` … `ROLLBACK`. Failure occurred at:

```sql
ALTER TABLE commerce_business_payment_connection OWNER TO bomi_payment_owner;
```

**PostgreSQL error:** `permission denied for schema public`

Earlier statements in `0043` (both `CREATE TABLE`, indexes, comments) succeeded **inside the transaction** and were rolled back. **No objects from that transaction remain.**

### Subsequent out-of-transaction debugging (separate incident)

After the rolled-back transaction, statement-by-statement debugging ran **outside** any transaction. That left partial `0043` artefacts on staging. This is **not** a failed commit of Gate C; it is **orphan DDL** that must be treated in cleanup planning.

### Why disposable / local passed but hosted failed

- Local disposable PostgreSQL typically uses a **superuser** `postgres` that can `ALTER … OWNER TO bomi_payment_owner` regardless of target role `public` schema `CREATE`.
- Hosted Supabase `postgres` is **not superuser** (`rolsuper = false`, read-only inventory 2026-12-18).
- Migration `0037` **intentionally** grants `bomi_payment_owner` only `USAGE` on `public`, and `CREATE` on schema `bomi` — **not** `CREATE` on `public`.
- PostgreSQL requires the **new owner** to have **`CREATE` on the containing schema** for `ALTER TABLE … OWNER TO` on objects in `public`. Hosted check: `has_schema_privilege('bomi_payment_owner','public','CREATE')` = **false**.

WP1 never hit this: **WP1 commerce payment tables remain owned by `postgres`**; ownership remediation `0040` only moved **`bomi` schema functions** to `bomi_payment_owner`, which succeeds because `0037` grants `USAGE, CREATE ON SCHEMA bomi TO bomi_payment_owner`.

INT-01 incorrectly assumed **`public` table ownership** could match the credential design narrative (“tables owned by `bomi_payment_owner`”) without a compatible hosted grant model.

---

## 2. Ownership and privilege compatibility matrix

### INT-01 migrations `0043`–`0049` (statements affecting privilege / ownership)

| File | Statement class | Hosted failure risk | Notes |
|------|-----------------|---------------------|-------|
| `0043` | `CREATE TABLE` / indexes | **Low** | Succeeded before failure |
| `0043` | `ALTER TABLE … OWNER TO bomi_payment_owner` (×2) | **BLOCKER** | Confirmed failure |
| `0044` | `CREATE TABLE` secret | Low (after `0043`) | — |
| `0044` | `ALTER TABLE … OWNER` (×1) | **BLOCKER** | Same rule |
| `0045` | `ADD COLUMN`, FK, index | Low | No OWNER |
| `0046` | `CREATE TABLE` / backfill | Low | — |
| `0046` | `ALTER TABLE … OWNER` (×3) | **BLOCKER** | Policy + late-success tables |
| `0047` | `ADD COLUMN`, FK | Low | — |
| `0048` | Permission seeds | Low | Idempotent inserts |
| `0049` | `DROP`/`ADD CHECK` on events | Low | Superuser-level DDL via `postgres` on owned table |

### `008_payment_connections.sql`

| Statement class | Hosted failure risk | Notes |
|-----------------|---------------------|-------|
| `GRANT SELECT (cols) ON commerce_orders TO bomi_payment_owner` | Low | Column grant |
| `REVOKE ALL` / `GRANT SELECT,INSERT,UPDATE` on INT-01 tables **TO bomi_payment_owner** | Low | Works when tables owned by **`postgres`** |
| `GRANT SELECT` connection + intents **TO bomi_payment_webhook** | Low | — |
| `CREATE OR REPLACE FUNCTION` … **SECURITY DEFINER** (many) | Low | Objects in `bomi` schema |
| `ALTER FUNCTION … OWNER TO bomi_payment_owner` (INT-01 helpers) | **Low** | `bomi` schema CREATE granted in `0037` |
| `CREATE OR REPLACE` `commerce_create_payment_intent` / `commerce_apply_payment_provider_event` | Low | **No** trailing `ALTER OWNER` in `008`; retains `007` owner (`bomi_payment_owner`) |
| `REVOKE ALL ON FUNCTION … FROM PUBLIC` + `GRANT EXECUTE` to `bomi_app` / webhook | Low | — |

### `033_commerce_payment_connections_rls.sql`

| Statement class | Hosted failure risk | Notes |
|-----------------|---------------------|-------|
| `REVOKE ALL ON TABLE … FROM PUBLIC` + dynamic revokes | Low | — |
| `GRANT SELECT … TO bomi_app` (not secret table) | Low | — |
| `ENABLE` / `FORCE ROW LEVEL SECURITY` | Low | Table owner `postgres` can alter |
| `CREATE POLICY` … **TO bomi_app** | Low | No policy on secret table (deny-all) |

### WP1 reference (`0037`, `007`, `0040`, `032`)

| Artefact | Hosted pattern |
|----------|----------------|
| `public` commerce payment tables | Owner **`postgres`** (`0037` creates; no `ALTER TABLE OWNER`) |
| `bomi` payment DEFINER functions | Owner **`bomi_payment_owner`** (`007`, `0040`) |
| `0037` role grants | `REVOKE ALL ON SCHEMA public FROM bomi_payment_owner`; `GRANT USAGE ON SCHEMA public`; `GRANT USAGE, CREATE ON SCHEMA bomi` |
| `032` RLS on payment tables | FORCE RLS + `bomi_app` SELECT policies |

### Security design vs ownership

Credential security depends on **FORCE RLS**, **secret-table deny-all**, **DEFINER-only DML paths**, and **table GRANTs to `bomi_payment_owner`** in `008` — not on `public` table ownership by `bomi_payment_owner`. Design doc table lists “DEFINER mutations” for secrets; `008` implements via **grants**, consistent with **`postgres`-owned tables**.

---

## 3. Hosted partial-state inventory (read-only, 2026-12-18)

Evidence file (local, not committed): `.local/sc-pay-int01-gate-c-remediation-readonly-inventory.json`

| Item | Confirmed state |
|------|-----------------|
| Project ref | `wadhuazwjgyvdcfceunu` |
| Database / role | `postgres` / `postgres` |
| PostgreSQL | **17.12** |

### INT-01 objects

| Object | Present | Owner | RLS | FORCE RLS | Policies | Row count |
|--------|---------|-------|-----|-----------|----------|-----------|
| `commerce_business_payment_connection` | **Yes** | `postgres` | on | **off** | **none** | **0** |
| `commerce_business_payment_connection_event` | **Yes** | `postgres` | on | **off** | **none** | **0** |
| `commerce_business_payment_connection_secret` | **No** | — | — | — | — | — |
| Other INT-01 tables (`0046`) | **No** | — | — | — | — | — |
| `connection_id` on intents | **No** (not verified this pass; consistent with pre-Gate-C preflight) | — | — | — | — | — |
| INT-01 functions (`commerce_public_cod_allowed`, `commerce_create_payment_connection`, etc.) | **No** | — | — | — | — | — |

### WP1/WP2 (unchanged)

| Object | Owner |
|--------|-------|
| `commerce_payment_intents` | `postgres` |
| `commerce_payment_provider_events` | `postgres` |
| `commerce_storefront_payment_provider_enablements` | `postgres` |
| `commerce_create_payment_intent` / `commerce_apply_payment_provider_event` | `bomi_payment_owner` (DEFINER) |

### Stray debug object

| Object | Present | Notes |
|--------|---------|-------|
| `_sc_pay_gate_c_probe` | **Yes** | Non-INT-01 probe table; should be removed in authorized cleanup |

### Role attributes (hosted; notable drift)

| Role | `rolsuper` | `rolbypassrls` |
|------|------------|----------------|
| `postgres` | false | **true** |
| `bomi_payment_owner` | false | **true** (0037 disposable expects **false** — hosted drift) |
| `bomi_app` | false | false |
| `bomi_payment_webhook` | false | false |

### Privileges (spot checks)

| Check | Result |
|-------|--------|
| `bomi_payment_owner` `CREATE` on `public` | **false** |
| `postgres` `CREATE` on `public` | **true** |

### Migration register

Human register (`BOMI-MIGRATION-REGISTER-001.md`) still lists **no** `0043`–`0049` / `008` / `033` applied — consistent with failed Gate C.

### Unverified without extra read-only queries

- Exact `connection_id` / `0045`–`0049` column-level state (assumed absent from preflight + function absence).
- Full `information_schema` privilege matrix (`schema_privileges` view unavailable on PG 17 Supabase).
- Whether `0043` `CREATE` left default RLS **enabled** via platform defaults (observed `relrowsecurity = true` without `033`).

---

## 4. Root cause summary

| Layer | Finding |
|-------|---------|
| **Immediate** | `ALTER TABLE … OWNER TO bomi_payment_owner` on `public` tables requires target role `CREATE` on `public`. |
| **Design mismatch** | INT-01 copied an ownership pattern that WP1 **did not** use for `public` commerce tables. |
| **Environment** | Supabase `postgres` is not superuser; cannot transfer ownership like disposable superuser. |
| **Partial state** | Orphan `0043` tables from **non-transactional debugging**, not from Gate C commit. |
| **Risk of partial** | **No data**; **no** dependent INT-01 objects; **no** RLS policies — **weaker** than intended until removed or completed. |

---

## 5. Remediation options compared

### Option A — Grant `CREATE` on `public` to `bomi_payment_owner`

| Pros | Cons |
|------|------|
| Unblocks existing `ALTER TABLE OWNER` lines without migration edits | **`bomi_payment_owner` could create arbitrary objects in `public`** if ever login-capable or compromised via DEFINER chains |
| Superficially similar to “grant more to payment owner” | **Not** what `0037` did (`CREATE` only on `bomi`) |
| | Does not retroactively fix **already-failed** apply without cleanup or idempotent skips |
| | On hosted, `bomi_payment_owner` already has **`BYPASSRLS`** (drift) — widening schema CREATE increases blast radius |

**Assessment:** Possible but **not recommended** as primary fix. A one-time `postgres` session grant does not match least-privilege or WP1 hosted pattern.

### Option B — Remove `public` table `ALTER OWNER`; keep `postgres` table ownership (align WP1)

| Pros | Cons |
|------|------|
| Matches **live WP1** (`commerce_payment_intents` owner `postgres`) | Requires **repository migration edits** + disposable re-run |
| `008` already **GRANTs** DML on INT-01 tables to `bomi_payment_owner` for DEFINER | Documentation/comments that said tables owned by payment owner need correction |
| **No** hosted privilege expansion | — |
| DEFINER function ownership in `bomi` unchanged | — |
| RLS / FORCE RLS / secret deny-all unchanged in intent | — |

**Assessment:** **Recommended.** Preserves all acceptance criteria in §6 when combined with cleanup and full reapply.

### Option C — Partial-object handling

| Approach | Assessment |
|----------|--------------|
| **Retain** partial tables and continue `0044`+ | **Unsafe:** re-running `0043` still executes failing `ALTER OWNER`; `CREATE IF NOT EXISTS` skips fixes |
| **Drop and recreate** (empty tables) | **Recommended** before reapply: **0 rows**, no external FKs in, only event→connection internal FK |

**Assessment:** **Drop** partial INT-01 tables (+ stray probe) in a **single transactional cleanup** authorized separately, then apply **fixed** migrations from `0043`.

---

## 6. Recommended approach (Option B + controlled Option C)

### Technical justification

1. **Hosted evidence** shows WP1 payment tables owned by **`postgres`** with security enforced by **RLS + DEFINER + grants** — same model INT-01 should use for new `public` tables.
2. **`008_payment_connections.sql`** already grants `bomi_payment_owner` the DML needed for SECDEF functions on those tables; ownership transfer is **redundant** on Supabase and **blocked** by `0037` public grants.
3. Partial objects are **empty** and **lack `033` policies** — cleanup restores a known “pre-INT-01” surface before a single transactional Gate C retry.
4. Avoids broadening `bomi_payment_owner` rights on `public`.

### Acceptance criteria mapping (§6)

| Requirement | How preserved after Option B |
|-------------|------------------------------|
| Business-owned connections | Schema + RLS + APIs unchanged |
| Encrypted secrets / isolation | Secret table + FORCE RLS + deny-all policy (033) + no `bomi_app` SELECT |
| DEFINER ownership / EXECUTE ACLs | `008` `ALTER FUNCTION` + grants unchanged |
| FORCE RLS / tenant isolation | `033` unchanged |
| Webhook role restrictions | `008` / `033` grants unchanged |
| COD / late-success | `0046`/`0049`/`008` logic unchanged |
| Payment state machine | `008` replace `commerce_apply_payment_provider_event` unchanged |
| WP1/WP2 compatibility | **Improves** alignment with hosted WP1 table ownership |

---

## 7. Proposed repository changes (not applied in this mandate)

| File | Change |
|------|--------|
| `database/migrations/0043_commerce_payment_connections.sql` | **Remove** both `ALTER TABLE … OWNER TO bomi_payment_owner`. Add short comment: public tables remain **`postgres` owned on Supabase**; DML via `008` grants to `bomi_payment_owner`. |
| `database/migrations/0044_commerce_payment_connection_secrets.sql` | **Remove** `ALTER TABLE … OWNER` (1 line). |
| `database/migrations/0046_commerce_payment_policy_and_methods.sql` | **Remove** three `ALTER TABLE … OWNER` lines. |
| Optional doc touch | INT-02 activation package §3 table owner row — clarify **function** owner vs **table** owner (no change required for execution if migrations fixed). |

**Local verification before any hosted retry:**

```bash
pnpm test:sc-pay-conn-disposable
pnpm test:sc-pay-int01r-residual-disposable
pnpm test:sc-pay-int01r-http-disposable
```

Update file checksums in apply audit when Gate C re-runs.

---

## 8. Proposed hosted SQL — **NOT EXECUTED**

### 8.1 Read-only reconfirmation (before cleanup or reapply)

```sql
-- Project / identity
SELECT 'wadhuazwjgyvdcfceunu'::text AS expected_ref, current_database(), current_user, version();

-- Partial INT-01 presence
SELECT to_regclass('public.commerce_business_payment_connection') IS NOT NULL AS conn,
       to_regclass('public.commerce_business_payment_connection_secret') IS NOT NULL AS secret,
       to_regprocedure('bomi.commerce_public_cod_allowed(uuid)') IS NOT NULL AS cod_fn;

-- Row counts
SELECT (SELECT count(*) FROM commerce_business_payment_connection) AS conn_rows,
       (SELECT count(*) FROM commerce_business_payment_connection_event) AS evt_rows;
```

### 8.2 Cleanup (authorized only if row counts = 0 and no unexpected FKs)

```sql
-- NOT EXECUTED — Gate C remediation cleanup only
BEGIN;

-- Dependency order: event before connection; remove stray probe
DROP TABLE IF EXISTS public.commerce_business_payment_connection_event;
DROP TABLE IF EXISTS public.commerce_business_payment_connection;
DROP TABLE IF EXISTS public._sc_pay_gate_c_probe;

COMMIT;
-- On any error: ROLLBACK; STOP; do not reapply migrations.
```

**Data loss:** None (0 rows). **Blast radius:** Only listed objects. **Rollback:** Restore from Gate A backup (full DB).

### 8.3 Gate C reapplication (after repo fix + cleanup + owner re-approval)

Apply in **one transaction**, same order as activation package:

`0043` → `0044` → `0045` → `0046` → `0047` → `0048` → `0049` → `008_payment_connections.sql` → `033_commerce_payment_connections_rls.sql`

Use session/direct pooler port **5432**, `HOSTED_EXECUTION_APPROVED=1`, git SHA containing migration fixes.

In-transaction smoke checks (minimum):

- `to_regclass('public.commerce_business_payment_connection')` not null
- `to_regprocedure('bomi.commerce_public_cod_allowed(uuid)')` not null
- `apply_result` CHECK contains `late_success_review`
- `pg_get_userbyid` on `commerce_public_cod_allowed` = `bomi_payment_owner`
- Secret table `force_rls` true; `bomi_app` has **no** SELECT privilege on secret table

---

## 9. Backup and rollback

| Step | Action |
|------|--------|
| Before cleanup or reapply | **New** Gate A backup **or** explicit owner acceptance of existing backup SHA `b859373…` if no staging writes since 2026-12-18T05:07:03Z |
| Cleanup failure | `ROLLBACK`; staging unchanged within txn |
| Reapply failure | `ROLLBACK` entire migration txn; if committed partial (should not), **full restore** from backup — **no PITR** on Free |
| Restore scope | **Entire** staging database |

---

## 10. Post-remediation verification (Gate D — separate approval)

After successful Gate C retry:

1. Run [`scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql`](../../../scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql).
2. Compare intent/order counts to Gate B baseline (0 / 8).
3. Update `BOMI-MIGRATION-REGISTER-001.md` under owner-authorized doc commit.
4. Gate **E** only after owner resolves **E vs F** dependency (per decision record).

---

## 11. Owner approval requests (separated)

| ID | Request | Required for recommended path? |
|----|---------|--------------------------------|
| **R1** | Approve **repository** migration edits (§7) and **local** disposable regression at new checksums | **Yes** |
| **R2** | Approve **hosted privilege change** (`GRANT CREATE ON public` …) | **No** (not recommended) |
| **R3** | Approve **hosted cleanup** SQL (§8.2) on `wadhuazwjgyvdcfceunu` | **Yes** (partial tables + probe) |
| **R4** | Re-approve **Gate C** migration apply (`0043`–`033`) after R1 + R3 | **Yes** |
| **R5** | Approve **Gate D** post-apply read-only verification | **After** successful R4 |

Do not request R2 if proceeding with Option B.

---

## 12. Assessment stop statement

| Item | Value |
|------|--------|
| Repository SHA (start/end) | `3b830380e86c6a14be6d85aa25624e27c85124b0` |
| Hosted DDL/DML executed | **None** (read-only SELECT only) |
| File created | `docs/implementation/storefront-commerce/BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-GATE-C-REMEDIATION-PLAN-001.md` |
| Provider / external activity | **None** |
| `DSams Oven & Table/` / `zList` | Untouched |

**Waiting for owner decision on R1, R3, R4 (and R5 after R4).**
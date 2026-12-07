# BOMI-IMPL-017 — Backup / Restore Qualification 001 (Supabase Free)

**Date:** 7 December 2026. **Tier:** Free — manual `pg_dump` only; **no PITR**.

---

## 1. What was drilled (7 Dec 2026)

| Step | Tool | Target |
| ---- | ---- | ------ |
| Dump | `hosted-free-backup.mjs` (`pg_dump -Fc --no-owner --no-acl`) | `.local/backups/bomi-staging-post-onboarding.dump` |
| Restore | `pg_restore` | Disposable `postgres:17-alpine` on loopback `:54348` |
| Verify | `hosted-migration-head-check.mjs` | Classification + onboarding markers |

**Head-check after restore:** `ONBOARDING_THROUGH_0016` — **PASS** (schema + data objects sufficient for classifier).

**pg_restore stderr:** **250 errors** — predominantly `role "bomi_app" does not exist` (and similar) when applying `CREATE POLICY` / `GRANT` statements that reference BOMI roles.

---

## 2. Distinction: schema/data vs operational recoverability

| Recovery aspect | Empty disposable + full `pg_restore` | Operational staging on Supabase |
| --------------- | -------------------------------------- | ------------------------------- |
| Tables, indexes, functions | Largely restored; head check **PASS** | N/A |
| RLS policies bound to `bomi_app` / `bomi_login` | **Fail** until custom roles exist | Roles created by **reviewed baseline SQL** |
| Application pool login (`bomi_login` + `SET LOCAL ROLE`) | **Not restored** by dump alone | Requires baseline role DDL + ops `LOGIN PASSWORD` |
| NestJS / Auth | Not in dump | Separate env + Supabase project |

**Conclusion:** The drill proves **dump integrity** and **schema/data replay** on an empty instance. It does **not** prove **one-step full cluster restore** without role provisioning.

---

## 3. Expected role errors (why they occur)

`hosted-free-backup.mjs` intentionally uses:

- `pg_dump --no-owner --no-acl`

Effects:

1. Dump still **embeds** SQL referencing role names (`bomi_app`, etc.) in policies and grants.
2. Disposable Postgres starts with only default roles — **no** `bomi_app`, `bomi_login`, `bomi` schema ownership chain as on Supabase.
3. `pg_restore` applies objects in dependency order; policy/grant statements error when the grantee role OID is missing.

**This is expected** and **not** evidence that the hosted Supabase database is corrupt.

---

## 4. Qualified Free-tier recovery procedures (approved evidence)

| Priority | Procedure | RPO | Evidence |
| -------- | --------- | --- | -------- |
| **A (primary)** | Re-apply reviewed SQL from repo: `apply-reviewed-sql-baseline.mjs` → `apply-onboarding-migrations.mjs` on new or wiped Supabase Free project | Last git-tagged migration | Disposable + hosted apply logs |
| **B (data snap)** | Pre-migration / post-migration dumps; after **roles exist** (procedure A or baseline on target), selective `pg_restore --data-only` for data recovery (advanced; rehearse separately) | Last dump timestamp | Dump files in `.local/backups/` |
| **C (catastrophic)** | New Free project + procedure A + re-seed synthetic staging data | Last dump + re-seed | Owner ops |

**Not available on Free:** Dashboard daily backup restore, PITR, point-in-time RTO guarantees.

---

## 5. Additional verification — repository re-apply path

**Intent:** Prove that **operational recoverability** on a fresh Postgres matches hosted migration evidence (roles + onboarding).

**Method:** Disposable Docker Postgres → `apply-reviewed-sql-baseline.mjs` → `apply-onboarding-migrations.mjs` (same gates as hosted) → `hosted-migration-head-check.mjs`.

**Result:** Recorded in §6 (executed 7 Dec 2026).

---

## 6. Repository re-apply recovery result (7 Dec 2026)

**Method:** Disposable `postgres:17-alpine` @ `127.0.0.1:54349` → `apply-reviewed-sql-baseline.mjs` → `HOSTED_EXECUTION_APPROVED=1 apply-onboarding-migrations.mjs` → post-check + head check.

| Check | Result |
| ----- | ------ |
| `migration_head` | **`ONBOARDING_THROUGH_0016`** |
| Roles `bomi_app`, `bomi_login` | **Present** (baseline includes `002_bomi_login.sql`) |
| `db:hosted-onboarding-post-check` | **PASS** |
| Policies / grants | **Applied without pg_restore role errors** |

**Interpretation:** **Operational recoverability** on Free tier is **primarily repository re-apply** (procedure A), not naked `pg_restore` alone.

---

## 7. C-17 qualification statement

| Claim | Allowed? |
| ----- | -------- |
| Manual backup files exist pre/post migrate | **Yes** — evidenced |
| Dump can be replayed to classify onboarding head | **Yes** |
| Single-step `pg_restore` restores full **application-ready** DB on empty Postgres without role DDL | **No** |
| Supabase Free meets IMPL-017 backup intent via **manual dump + repo re-apply** | **Yes**, with §4 limitations |
| PITR / automatic daily backup | **No** — not claimed |

**Package impact:** C-17 **PASS (Free-limited)** — not a waiver of original PITR language; **substituted evidence type** per owner Free directive.
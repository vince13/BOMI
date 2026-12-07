# BOMI-IMPL-017 — Hosted Free Execution Evidence 001

**Date:** 7 December 2026. **Project:** `wadhuazwjgyvdcfceunu` (BOMI), org `pditffeyvrnsanjtumvy`, **West EU (Ireland)** / `eu-west-1`.  
**Tier:** Supabase **Free** ($0; Pro/PITR/paid add-ons not used).  
**Credentials:** Root `.env.local` → `DATABASE_ADMIN_URL` (session pooler, user `postgres.wadhuazwjgyvdcfceunu`); values not recorded here.

---

## 1. Pre-execution suitability

| Check | Result |
| ----- | ------ |
| Dedicated non-production project | **PASS** — new **BOMI** project (2026-12-07); separate from **OkposiDigital Project** (`lmlodqvidnuatjesybrj`) |
| CLI link | **PASS** — `infrastructure/staging` → `wadhuazwjgyvdcfceunu` |
| Project health (API) | **ACTIVE_HEALTHY**, Postgres **17.12** |
| Subscription plan (API) | **Not exposed** in CLI — **PENDING** dashboard verification — `BOMI-IMPL-017-FREE-TIER-BILLING-VERIFICATION-001.md` |
| Paid add-ons / PITR | **Not enabled** (no dashboard/API evidence of purchase) |
| Region note | Preferred `eu-central-1`; actual **`eu-west-1`** — **accepted** per owner directive (no recreate) |
| Initial migration head | `EMPTY_OR_NO_BASELINE` |
| `postgres` role | `super=false`, `bypassrls=true` (Supabase-shaped; Option A harness used) |

---

## 2. Execution log (approved runbook)

| Step | Command / artefact | Result |
| ---- | ------------------ | ------ |
| Pre-baseline backup | `BACKUP_LABEL=pre-baseline npm run db:hosted-free-backup` | **PASS** → `.local/backups/bomi-staging-pre-baseline.dump` |
| Baseline `0001`–`0014` + policies + identity | `apply-reviewed-sql-baseline.mjs` | **PASS** (~9s); non-superuser session |
| Preflight §2.2 | `bomi-staging-preflight-queries.mjs` | **PASS** (with head check) |
| Pre-onboarding backup | `BACKUP_LABEL=pre-onboarding` | **PASS** → `bomi-staging-pre-onboarding.dump` |
| Onboarding `0015→015→0016→016` | `HOSTED_EXECUTION_APPROVED=1 apply-onboarding-migrations.mjs` | **PASS** |
| Post-migration check | `db:hosted-onboarding-post-check` | **PASS** (harness adapted for hosted `PUBLIC` role + `relkind='r'`) |
| Final head | `db:hosted-head-check` | **`ONBOARDING_THROUGH_0016`** |
| Post-onboarding backup | `BACKUP_LABEL=post-onboarding` | **PASS** → `bomi-staging-post-onboarding.dump` (~1.7 MB) |
| DB size | `pg_database_size` | **19 MB** (within Free 500 MB) |
| Hosted pooler rehearsal | `bomi-staging-pooler-rehearsal.mjs` (txn **6543**, tenant ref, SSL no-verify) | **PASS** |
| Restore drill (dump replay) | `pg_restore` post dump → disposable `postgres:17` @ `:54348` + head check | **PASS** head; **250** role/policy errors — see `BOMI-IMPL-017-RESTORE-QUALIFICATION-001.md` |
| Restore drill (repo re-apply) | Fresh disposable @ `:54349` → baseline + onboarding scripts | **PASS** — full roles, policies, post-check, head `ONBOARDING_THROUGH_0016` |

**Reviewed migration SQL:** unchanged.

---

## 3. C-14–C-17 reconciliation

| ID | Status | Evidence |
| -- | ------ | -------- |
| **C-14** | **PASS** | Identity + link + health above; README updated |
| **C-15** | **PASS** | Hosted onboarding batch applied; head `ONBOARDING_THROUGH_0016` |
| **C-16** | **PARTIAL** | DB post-check + pooler **PASS**; hosted seed **PASS**; PWA live @ `bomi-murex.vercel.app` (no `BOMI_API_URL`); **A2–A7 NOT EXECUTED** — see `BOMI-IMPL-017-WP05-HOSTED-ASSURANCE-EVIDENCE-001.md` |
| **C-17** | **PASS (Free-limited)** | Manual dumps pre/post; restore drill proves **schema+data replay** to disposable with head match; **not** PITR, **not** dashboard daily backup |

---

## 4. Hosted assurance matrix (A1–A9)

| ID | Criterion | Status |
| -- | --------- | ------ |
| A1 | Post-check exit 0 | **PASS** |
| A2–A7 | Auth, tenant isolation, workflow, API, PWA on **live staging URLs** | **NOT EXECUTED** (deploy gate) |
| A8 | Manual backup files + restore drill | **PASS** (limitations §3) |
| A9 | Pooler / session context | **PASS** (hosted Supavisor txn) |

---

## 5. Backup / recovery limitations (Free)

- **RPO:** Last manual dump only (`pre-onboarding`, `post-onboarding`).
- **RTO:** Owner-dependent; drill used disposable Docker Postgres.
- **Not claimed:** PITR, automatic daily backups, zero-error full cluster restore without role provisioning.

---

## 6. WP05 — application assurance (in progress)

**Owner directive (7 Dec):** proceed with existing Vercel PWA + deploy Nest API (Fly/Render $0).  
**Evidence:** `BOMI-IMPL-017-WP05-HOSTED-ASSURANCE-EVIDENCE-001.md` — seed + tooling **PASS**; API deploy + A2–A7 **pending** JWT secret + platform auth.

## 7. Package recommendation

**NOT ACCEPTANCE-READY** until **C-16 A2–A7** (post-deploy) + **C-18** + **billing §4 attestation** (`FREE-TIER-BILLING-VERIFICATION-001.md`). **C-14, C-15, C-17 (Free-limited)** satisfied; **C-16 PARTIAL**.

**PLATFORM OPEN:** R9, RES-1–8, R2/RES-2, `authority_limits.enforcement=not_enforced`.
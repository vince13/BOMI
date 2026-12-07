# BOMI — Staging Provisioning Recovery and Compatibility 001

**Date:** 7 December 2026. **Authorisation:** Owner — provisioning recovery (local BOMI `bomi-staging` only).  
**Does not authorise:** hosted Supabase Pro spend, onboarding migrations `0015`–`016`, accepted migration file edits, git operations, hosted assurance.  
**IMPL-017:** PACKAGE NOT ACCEPTED.

**Related:** `BOMI-IMPL-017-STAGING-MIGRATION-PREFLIGHT-001.md`, `infrastructure/staging/README.md`.

---

## Executive summary

| Area | Result |
| ---- | ------ |
| Docker / registry recovery | **Partial PASS** — root cause identified; workable start path found |
| Full local Supabase stack | **PASS** (re-verified 7 Dec) — 13 services up; **DB, pooler, analytics, vector, Kong, auth, storage** healthy; `imgproxy` optional/stopped |
| Baseline on Supabase-shaped Postgres (`postgres` user) | **PASS** after **Option A** harness (7 Dec 2026) |
| Option A harness | **IMPLEMENTED** — reviewed SQL unchanged |
| Hosted cloud staging | **NOT EXECUTED** (expenditure not authorised) |

---

## 1. Docker recovery

### 1.1 Symptoms (prior attempts)

- Container DNS via Docker bridge **`192.168.5.1:53`** (host resolver often **`192.168.1.1`**).
- **`registry-1.docker.io`**: intermittent resolution / TLS / truncated layer pulls (`short read: unexpected EOF`).
- **`public.ecr.aws` / `ghcr.io`**: resolution failures from default container DNS; **OK** with explicit `--dns 8.8.8.8` or `--dns 1.1.1.1`.

### 1.2 Diagnosis (evidence)

| Test | Outcome |
| ---- | ------- |
| `alpine` + default DNS → `registry-1.docker.io` | Resolved (when network stable) |
| `alpine` + default DNS → `public.ecr.aws` | **bad address** |
| `alpine` + `--dns 8.8.8.8` → `public.ecr.aws` | **OK** |
| `alpine` + `--dns 1.1.1.1` → `ghcr.io` | **OK** |

**Conclusion:** Primary friction is **Docker’s embedded DNS forwarder (`192.168.5.1`)**, not BOMI code. Fixes are environmental: stable LAN DNS, Docker Desktop DNS settings, or Supabase CLI **`--dns-resolver https`**.

### 1.3 Successful start command (local)

From `infrastructure/staging/`:

```bash
npm exec supabase -- start --dns-resolver https --ignore-health-check
```

- Without `--ignore-health-check`, the CLI **stops all containers** when analytics/vector/realtime/pooler miss the **2s** health window (slow host / memory pressure).
- **`--dns-resolver https`** reduces registry pull failures vs broken forwarder DNS.

**Do not** loop bare `supabase start` without DNS/health flags while DNS is misbehaving.

### 1.4 Full-stack health

**Initial recovery (strict health gate / cold start):** analytics, vector, pooler, storage sometimes **unhealthy** until warm-up; bare `supabase start` could **tear down** the stack on `HealthCheckTimeoutError`.

**Re-verification (7 Dec 2026, warm stack):**

| Container | Status |
| --------- | ------ |
| `supabase_db_bomi-staging` | **healthy** |
| `supabase_pooler_bomi-staging` | **healthy** (Supavisor **54353**) |
| `supabase_analytics_bomi-staging`, `supabase_vector_bomi-staging` | **healthy** |
| Kong, auth, rest, storage, studio, pg_meta, realtime, inbucket | **healthy** or running |
| `supabase_imgproxy_bomi-staging` | **stopped** (optional; not required for DB baseline) |

**Count:** 13 named `bomi-staging` containers observed (imgproxy may be stopped by CLI).

**Bare retry (authorised):** `npm exec supabase -- start` from `infrastructure/staging/` exited **0** with all core services already up (no image re-pull loop). When DNS is broken or the host is cold, still prefer `--dns-resolver https` and/or `--ignore-health-check` per §1.3.

**Distinction:** This is **local Supabase CLI stack** (`project_id: bomi-staging`, ports **54351–54353**). It is **not** hosted Supabase Pro and **not** a completed IMPL-017 staging migration target until baseline + preflight pass.

**Non-secret endpoints:** API `http://127.0.0.1:54351`, Postgres direct `127.0.0.1:54352`, pooler configured on **54353** (see `supabase status`; credentials stay in CLI output / secret store only).

### 1.5 Clean DB reset attempt (7 Dec 2026)

`supabase db reset --yes` completed (CLI exit **0**, ~2.6 min). Tail of the log showed **`HealthCheckTimeoutError`** for **`supabase_storage_bomi-staging`** (storage endpoint not ready during the strict health window). Treat this like other stack health races: use **`--ignore-health-check`** on start if needed, confirm **`supabase_db_bomi-staging`** before baseline apply. **`status -o json`** (non-secret fields only): **`DB_URL`** `postgresql://postgres:…@127.0.0.1:54352/postgres`, **`API_URL`** `http://127.0.0.1:54351` (no **`POOLER_URL`** in output while pooler is unhealthy).

### 1.6 Remaining infrastructure blockers

1. Make Docker DNS reliable (host/Docker Desktop) or always use `--dns-resolver https` for starts.
2. Optional: exclude non-essential services for DB-only work: `supabase start -x analytics,vector,logflare` (faster; document in runbook).
3. Pooler/analytics/vector health for **full** parity with hosted stack — revisit after memory/DNS stable; **pooler** is required for R9/GUC rehearsal before hosted migration.

---

## 2. PostgreSQL privilege investigation

### 2.1 Failing statement

**File:** `database/migrations/0001_tenant_foundation.sql`  
**Line 15:**

```sql
ALTER ROLE bomi_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
```

**Preceding lines 7–13:** `DO` block `CREATE ROLE bomi_app …` with **identical** attributes (idempotent if role missing).

**Error (session user `postgres` @ `127.0.0.1:54352`):**

```text
permission denied to alter role
DETAIL: Only roles with the SUPERUSER attribute may alter roles with the SUPERUSER attribute.
```

**Narrow trigger:** As `postgres`, `ALTER ROLE <role> NOLOGIN` **succeeds** on a role this session created; `ALTER ROLE … **NOSUPERUSER** …` (and the full attribute list in `0001` / `002`) **fails** with the message above. The migration assumes a **true superuser** can always re-apply `NOSUPERUSER` via standalone `ALTER`; Supabase’s non-superuser `postgres` cannot.

### 2.2 Execution roles (local Supabase Postgres 17)

| Role | `rolsuper` | `rolcreaterole` | `rolbypassrls` | Notes |
| ---- | ---------- | --------------- | -------------- | ----- |
| `supabase_admin` | **true** | true | true | Break-glass local superuser |
| `postgres` (CLI default `DB_URL`) | **false** | true | true | **Matches hosted “migration” posture** — not full superuser |
| `authenticator` | false | false | false | Request path |

### 2.3 Required privilege

- **`CREATE ROLE` …** — succeeds as `postgres` (has `CREATEROLE`).
- **`ALTER ROLE` … NOSUPERUSER …** — **fails** as `postgres`; **succeeds** as `supabase_admin`.

The `ALTER` duplicates the `CREATE` attribute list. It exists to **re-harden** `bomi_app` on disposable **superuser** `postgres` (Docker `54329` / isolation DB). On Supabase-shaped instances, **`CREATE` alone** is sufficient:

| Test | Result |
| ---- | ------ |
| Execute `0001` **without** line 15 as `postgres` | **PASS** — `bomi_app` created with `rolsuper=false`, `rolcanlogin=false` |

### 2.4 Second role file

**File:** `database/roles/002_bomi_login.sql` — same pattern (`CREATE` + `ALTER ROLE bomi_login`, `GRANT bomi_app TO bomi_login`). **`ALTER` will fail under `postgres`** for the same reason.

### 2.5 Later baseline statements (sequence scan)

| Category | Examples | Superuser required? |
| -------- | -------- | --------------------- |
| Extensions | `CREATE EXTENSION pgcrypto` (`0001`) | **No** — verified as `postgres` on local Supabase |
| Schemas / tables / functions | `0002`–`0014`, policies | **No** — standard DDL as migration role |
| `REVOKE TEMPORARY ON DATABASE` | `013_construction_rls.sql`, `014_r9_hardening_rls.sql` | **No** — verified as `postgres` on local Supabase |
| `REVOKE CREATE ON SCHEMA` / table grants | RLS policy files | **No** — migration role |
| `CREATE ROLE` / `ALTER ROLE` | `0001`, `002_bomi_login` only | **`ALTER` needs superuser** (or omit redundant `ALTER`) |

No other `CREATE ROLE` / `ALTER ROLE` in reviewed SQL tree.

### 2.6 Supabase managed PostgreSQL (hosted, literature + local surrogate)

- Dashboard / pooler connection uses a **`postgres` role that is not full superuser** (same class as local CLI).
- Platform roles (`supabase_admin`, `authenticator`, …) are managed; **`supabase_admin` is not a documented hosted migration credential**.
- BOMI ADR-006 already assumes a **privileged migration connection** separate from `bomi_app`; on Supabase that is **`postgres`**, not OS superuser.

---

## 3. Supabase compatibility assessment

### 3.1 Can baseline run without weakening security?

| Control | Assessment |
| ------- | ---------- |
| RLS / FORCE RLS | **Compatible** — applied as migration role; no change proposed |
| `bomi_app` NOLOGIN, NOBYPASSRLS | **Compatible** — via `CREATE ROLE` |
| Tenant isolation | **Compatible** — unchanged |
| Permission boundaries | **Compatible** — REVOKE/GRANT patterns run as `postgres` |
| Identity / `bomi_login` | **Blocked** only on redundant `ALTER ROLE` + `GRANT` until role exists; fix below |

**Weakening avoided:** Do **not** grant `postgres` superuser or run routine migrations as `supabase_admin` on hosted.

### 3.2 Option A implementation (OWNER-APPROVED 7 Dec 2026)

**Files (harness only; reviewed SQL unchanged):**

| File | Role |
| ---- | ---- |
| `scripts/database/reviewed-sql-baseline.mjs` | Shared apply: skip two `ALTER ROLE` hardening lines when migration session is non-superuser; `verifyHardenedRoleAttributes` after `0001` / `002_bomi_login` |
| `scripts/database/apply-reviewed-sql-baseline.mjs` | CLI wrapper |
| `scripts/database/apply-reviewed-sql-baseline-disposable-test.mjs` | Disposable superuser + optional Supabase-shaped URL |
| `scripts/database/tenant-isolation.mjs` | Uses shared `applyReviewedSqlBaseline` |
| `package.json` | `test:baseline-disposable` script |

**Behaviour:** Superuser sessions execute both `ALTER ROLE` statements. Non-superuser (`postgres` on local/hosted Supabase) skips them and **fails closed** if `bomi_app` / `bomi_login` lack `NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`. No `supabase_admin` on the migration path.

### 3.3 Validation (7 Dec 2026, local `bomi-staging`)

| Step | Command | Outcome |
| ---- | ------- | ------- |
| Disposable superuser | `node scripts/database/apply-reviewed-sql-baseline-disposable-test.mjs` | **PASS** (~60s); `session superuser=true`; role verify + `tenants` RLS |
| Supabase-shaped apply | `DATABASE_ADMIN_URL=postgresql://postgres:…@127.0.0.1:54352/postgres node scripts/database/apply-reviewed-sql-baseline.mjs` | **PASS** (~29s); `non-superuser (skip ALTER ROLE; verify attributes)` |
| Preflight §2.2 | `node scripts/database/bomi-staging-preflight-queries.mjs` | **PASS** — `onboarding_tables=0`, `onboarding_submit_revision=absent`, `workflow_permission_grants_rls=rls=true force=true` |
| Role attributes (psql) | `bomi_app` / `bomi_login` all hardening flags **false**; `GRANT bomi_app TO bomi_login` present | **PASS** |
| Tenant isolation | `npm run test:isolation` | **PASS** (~148s) |
| Typecheck | `pnpm typecheck` | **PASS** |
| Lint | `npm run lint` | **PASS** on changed files; pre-existing `impl017-local-rollback-rehearsal.mjs` unused `wa` |
| `git diff --check` | — | **Pre-existing** trailing whitespace in `infrastructure/staging/README.md` (not introduced by Option A) |

**Evidence (non-secret):** PostgreSQL **17.12** on `127.0.0.1:54352`; pre-migration onboarding absent as expected for baseline-only staging.

### 3.4 Not validated in this pass

- Pooler transaction path (`54353`) `SET LOCAL ROLE` / session GUC rehearsal (**R-04**).
- Hosted Supabase Pro project (**R-05**).
- Onboarding **`0015`–`016`** (**R-06**).

---

## 4. Required remediation and blockers

| ID | Item | Owner action |
| -- | ---- | ------------ |
| R-01 | Approve **Option A** for redundant `ALTER ROLE` | **DONE** (owner 7 Dec) |
| R-02 | Stabilise Docker DNS or document `--dns-resolver https` in runbook | Ops |
| R-03 | Full baseline apply + preflight on local `bomi-staging` | **PASS** (§3.3) |
| R-04 | Pooler transaction-mode rehearsal on Supavisor **54353** | **PASS** — tenant `pooler-dev`, user `bomi_login.pooler-dev`, `bomi-staging-pooler-rehearsal.mjs` (R9 platform residual still OPEN) |
| R-05 | Hosted Supabase Pro + non-secret project identity | **Separate authorisation** (expenditure) |
| R-06 | Onboarding batch `0015`–`016` | **Not authorised** |

---

## 5. Recommended local operator sequence

```bash
cd infrastructure/staging
npm exec supabase -- start --dns-resolver https --ignore-health-check
npm exec supabase -- db reset --yes   # when a clean BOMI baseline apply is required
export DATABASE_ADMIN_URL="postgresql://postgres:postgres@127.0.0.1:54352/postgres"
node ../../scripts/database/apply-reviewed-sql-baseline.mjs
node ../../scripts/database/bomi-staging-preflight-queries.mjs
npm run test:baseline-disposable   # optional matrix: Docker superuser; add RUN_BOMI_STAGING_BASELINE_TEST=1 after reset
```

---

## 6. Classification

| Requirement | Classification |
| ----------- | -------------- |
| Docker recovery understood | **PASS** |
| Full local stack operational | **PASS** (re-verify after cold-start caveats in §1.3–1.4) |
| Privilege root cause | **PASS** |
| Baseline compatible without SQL edit | **PASS** (Option A harness) |
| Local baseline + preflight | **PASS** (§3.3) |
| Hosted staging | **NOT VERIFIED** |

**Stop point (7 Dec 2026):** Local **`bomi-staging`** holds reviewed baseline **0001–0014** + policies + identity. **Do not** run onboarding migrations or hosted assurance without separate owner authorisation. **IMPL-017** remains **PACKAGE NOT ACCEPTED**.
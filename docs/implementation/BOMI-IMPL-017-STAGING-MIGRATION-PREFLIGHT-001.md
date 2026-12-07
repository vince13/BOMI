# BOMI-IMPL-017 — Staging Migration Preflight 001

**Date:** 7 December 2026. **Authorisation:** Owner — **PREFLIGHT ONLY** (no staging SQL, no state change, no provisioning).  
**Governance:** WP01–WP04 **OWNER-ACCEPTED**; local rollback rehearsals **PASS**; staging migration **NOT AUTHORISED**; hosted assurance **NOT AUTHORISED**; IMPL-017 **PACKAGE NOT ACCEPTED**.

**Overall recommendation:** **NOT READY FOR OWNER AUTHORISATION** (staging migration **execution**).

**Update (7 Dec 2026):** Local provisioning recovery documented in `BOMI-STAGING-PROVISIONING-RECOVERY-001.md` (Docker DNS, partial full stack, `ALTER ROLE` compatibility). **Owner approved Supabase Free** hosted staging (`BOMI-IMPL-017-HOSTED-APPROVAL-REQUEST-001.md` rev.3); Pro/PITR **denied**. Hosted project still **NOT PROVISIONED** (CLI auth required).

**Stop condition (§1):** The target **staging Supabase database cannot be positively identified** from approved repository artefacts or from non-secret environment classification available to this preflight. Hosted baseline, backup, pooler, and post-check sections are therefore **NOT VERIFIED** against a real staging instance.

---

## Requirement classification summary

| # | Requirement area | Classification | Notes |
| - | ---------------- | -------------- | ----- |
| 1 | Staging environment identity | **FAIL** | No provisioned staging project documented or reachable read-only |
| 2 | Baseline migration verification (staging) | **NOT VERIFIED** | No staging DB access; expected head documented below |
| 3 | Backup and recovery readiness | **NOT VERIFIED** | No Supabase project; no recoverable backup evidence |
| 4 | Migration execution readiness (plan + local evidence) | **PASS** (plan) / **NOT VERIFIED** (staging) | Artefacts and local drills complete; staging apply unchecked |
| 5 | Pooler and GUC assessment (hosted) | **NOT VERIFIED** | Architecture documented; no Supavisor/PgBouncer proof on staging |
| 6 | Security and operational risks | **PASS** (identification) | Risks listed; mitigations partly outstanding |
| 7 | Unresolved blockers | **FAIL** | Staging provisioning + R9 hosted verification + backup evidence |
| 8 | Proposed execution steps | **PASS** | Aligned with execution plan; blocked until §1–3 satisfied |
| 9 | Execution authorisation readiness | **NOT READY** | See §10 |

---

## 1. Staging environment identity

### 1.1 Evidence reviewed (read-only, no credentials)

| Source | Finding |
| ------ | ------- |
| `docs/operations/environments.md` | **Staging** row: cloud stack “**Not created**”; synthetic data only when authorised |
| `infrastructure/staging/README.md` | Placeholder: configuration added **only after** owner approves Supabase/Vercel/API projects |
| `infrastructure/development/docker-compose.yml` | **Development** Postgres on loopback port **54329** — not staging |
| `.env.example` | `SUPABASE_URL` empty; local `DATABASE_URL` template only |
| Maintainer `.env.local` (classification only, values not recorded) | `DATABASE_URL` → **local**; `SUPABASE_URL` → **empty** |
| `docs/operations/backup-and-recovery.md` | “**No Supabase project** and no R2 bucket exist” |
| `docs/decisions/README.md` ADR-003 | Supabase approved as **model**; “**None is created yet**” / provisioning **not approved** |

### 1.2 Staging identity table (to be completed when provisioned)

| Field | Status |
| ----- | ------ |
| Supabase project name / ref | **NOT IDENTIFIED** |
| Organisation / environment label | **NOT IDENTIFIED** (intended: non-production **staging** per ADR-012) |
| Database host class | **NOT APPLICABLE** until project exists |
| Production vs staging vs shared dev | **Cannot confirm** — no hosted target in repo or env |
| PostgreSQL version (hosted) | **NOT VERIFIED** (local disposable drills use **16**; Supabase minor version must be read from dashboard/SQL when live) |
| Current applied migration head (hosted) | **NOT VERIFIED** |
| RLS / platform config (hosted) | **NOT VERIFIED** |
| Connection paths (direct vs pooler) | **NOT VERIFIED** |

### 1.3 Classification

**§1 Staging environment identification: FAIL** — positive identification of a **staging** Supabase project is impossible without owner provisioning and non-secret documentation (e.g. project ref in `infrastructure/staging/` **without** secrets, or ops register).

**STOP for any further hosted inspection** until a named staging project is designated.

### 1.4 Addendum — owner-directed reconnaissance (extended search, same date)

Second-pass search before provisioning a **new** cloud staging project. **No credentials read or recorded.** Goal: confirm whether a **BOMI** staging target already exists but was undocumented.

| Search scope | Result |
| ------------ | ------ |
| Entire BOMI repo for `*.supabase.co` URLs | **Only** placeholder `project-ref.supabase.co` in tests/docs — **no** real project ref committed |
| `git log -S supabase.co` on tracked files | **No** historical committed cloud project URL |
| `infrastructure/staging`, `infrastructure/production`, `deployment/vercel.md` | Placeholder / “**not created**” |
| `.env.local` / `.env.example` (keys + **classification** only) | `DATABASE_URL` / `DATABASE_URL_APP` → **local-postgres**; all `SUPABASE_*` → **empty** |
| GitHub Actions `foundation.yml` | Ephemeral **postgres:16** service on CI — **not** a persistent staging DB |
| Cursor agent transcript (BOMI) for real `https://<ref>.supabase.co` | **No matches** |
| Impl evidence folders (`BOMI-IMPL-001/002-VG1`) | Explicit “**No project exists**” |
| `~/.supabase` on maintainer machine | CLI cache/locks only — **no** linked cloud `projects` manifest |
| Vercel link (`.vercel/project.json`) | **None** in `apps/web` |
| Supabase CLI in PATH | **Not installed** (local stacks may still exist via Docker labels) |

**Local databases on maintainer machine (not cloud staging):**

| Asset | Classification vs ADR-012 “staging” | BOMI link |
| ----- | ----------------------------------- | --------- |
| `infrastructure/development/docker-compose.yml` → loopback **54329** | **Development** (documented) | **Yes** — primary local dev Postgres 16 |
| `pnpm test:isolation` → disposable `bomi_isolation` | **Disposable test** | **Yes** |
| IMPL-017 rollback containers (`54344` / `54345`) | **Disposable test** (destroyed after run) | **Yes** |
| Docker `bomi-review-pg` → **54330** | **Disposable review** (IMPL-012 focused-review probe) | **Yes** — documented in `BOMI-IMPL-012-FOCUSED-REVIEW.md`; not a persistent environment |
| Docker `supabase_*_task5u-local-supabase` → **54322** | **Local Supabase CLI stack** (Postgres **17** in container) | **No** — workdir `/Users/newgen/task5u-local-supabase`; **zero** `bomi` string matches in that tree; **not** under `Desktop/BOMI` |

**Conclusion of addendum:** There is **no evidence** of an existing **hosted Supabase staging project for BOMI** in the repository, workspace env files, or git history. What may feel like “staging” on the machine is **local development**, **disposable verification**, or an **unrelated** local Supabase project (`task5u-local-supabase`). Per ADR-012, **staging** is defined as a **separate cloud** Supabase project (synthetic data), which remains **“Not created”** in `docs/operations/environments.md`.

**Owner action if a cloud project was created outside this repo** (e.g. only in Supabase dashboard): provide **non-secret** identity (project ref, org, region, environment label) for `infrastructure/staging/` so preflight §2.2 can run read-only — **without** pasting connection strings into git.

---

## 2. Baseline migration verification (expected vs staging)

### 2.1 Intended batch (from independent review + execution plan)

**Pre-migration head (staging must match before apply):**

- Migrations **`0001`–`0014`** including `0014_r9_hardening.sql`
- Policies **`001`–`014`** including `014_r9_hardening_rls.sql`
- Functions/roles: `001_tenant_access.sql`, `002_subject_identity.sql`, `002_bomi_login.sql`
- **Absence** of onboarding objects from **`0015` / `015` / `0016` / `016`** (no `onboarding_*` tables, no `0016` partial indexes, pre-`0016` `workflow_permission_grants` CHECK)

**Authorised apply sequence (single batch, in order):**

```text
0014* (already present) → 0015 → 015 → 0016 → 016
```

Where:

| Step | Artefact |
| ---- | -------- |
| 1 | `database/migrations/0015_onboarding_foundation.sql` |
| 2 | `database/policies/015_onboarding_rls.sql` |
| 3 | `database/migrations/0016_onboarding_wp02_enforcement.sql` |
| 4 | `database/policies/016_onboarding_wp02_enforcement_rls.sql` |

`0016` and `016` are **mandatory** in the same batch as `0015`/`015` (`BOMI-IMPL-017-MIGRATION-INDEPENDENT-REVIEW-001.md`).

### 2.2 Read-only preflight queries (run on staging **after** identity confirmed; **no DDL**)

Execute as migration-privileged read-only session (or `postgres` read-only if policy allows):

```sql
-- A. Onboarding not already present
SELECT count(*) AS onboarding_tables
FROM information_schema.tables
WHERE table_schema = 'public' AND table_name LIKE 'onboarding_%';

-- B. workflow_permission_grants pre-0016 constraint shape (if not yet migrated)
SELECT pg_get_constraintdef(oid) AS check_def
FROM pg_constraint
WHERE conname = 'workflow_permission_grants_scope_type_check';

SELECT is_nullable
FROM information_schema.columns
WHERE table_name = 'workflow_permission_grants' AND column_name = 'scope_id';

-- C. 0016 indexes must be absent pre-migration
SELECT indexname FROM pg_indexes
WHERE indexname IN (
  'workflow_permission_grants_tenant_workflow_approve_one_active',
  'onboarding_reviews_one_decision_per_revision_reviewer'
);

-- D. Core helper present
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'bomi'
  AND p.proname IN (
    'current_actor_holds_workflow_permission',
    'onboarding_submit_revision'
  );

-- E. PostgreSQL version
SELECT version();

-- F. RLS on workflow_permission_grants
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname = 'workflow_permission_grants';
```

**Expected pre-migration:** `onboarding_tables = 0`; `scope_id` **NO**; CHECK **without** `'tenant'`; **zero** rows in (C); `onboarding_submit_revision` **missing**; PostgreSQL **16.x** (confirm against Supabase setting).

### 2.3 Migration tracking

The repo applies reviewed SQL files **in order** (`ADR-006`); there is **no** committed Supabase migration history table mapping in this workspace. Staging inventory must be established by:

- Ops migration log / runbook, **or**
- Catalogue comparison above + file manifest in §2.1

### 2.4 WP01–WP04 compatibility (staging)

| Check | Classification |
| ----- | -------------- |
| Disposable WP01/WP02/WP04 matrices | **PASS** (documented in WP04 §10 / acceptance records) |
| Staging catalogue matches pre-`0015` platform | **NOT VERIFIED** |
| Partial or duplicate onboarding apply | **NOT VERIFIED** |

**Policy:** **Do not repair** a divergent staging database without separate owner approval.

### 2.5 Classification

**§2 Baseline on staging: NOT VERIFIED** (no target DB).

---

## 3. Backup and recovery readiness

| Item | Evidence | Classification |
| ---- | -------- | -------------- |
| Automatic daily backups | **Not on Free**; Pro/PITR **owner-denied** | **N/A** — use manual `hosted-free-backup.mjs` |
| PITR | **Not approved** | **N/A** |
| Manual `pg_dump` pre/post migrate | Runbook + `BOMI-IMPL-017-FREE-TIER-FEASIBILITY-001.md` §4 | **NOT VERIFIED** (no project) |
| Most recent recoverable backup | None cited | **NOT VERIFIED** |
| RPO / RTO for staging | **Not defined** (`backup-and-recovery.md`) | **NOT VERIFIED** |
| Restore procedure rehearsed | “**This procedure has not been executed**” | **NOT VERIFIED** |
| Responsible recovery operator | Not named in repo | **NOT VERIFIED** |
| Expected impact / window | DDL on low-volume new tables; still requires ops window (`execution plan §7`) | **PASS** (planning) |

### 3.1 Rollback vs PITR (distinction)

| Mechanism | Scope | Local evidence |
| --------- | ----- | -------------- |
| **Manual migration rollback** | Reverse `0015`–`016` DDL + platform inverse for `0016` | Onboarding teardown: `BOMI-IMPL-017-LOCAL-ROLLBACK-REHEARSAL-001.md` **PASS** (disposable). Full `0016` platform: `BOMI-IMPL-017-0016-FULL-ROLLBACK-VERIFICATION-001.md` **PASS** (disposable). **Limitation:** onboarding table teardown **not** re-verified beyond original rehearsal. |
| **Point-in-time recovery** | Whole database to timestamp | **Not on Free**; **not approved** — manual dump + optional restore drill only |

**Do not claim recoverability** until dashboard backup timestamp + restore drill evidence exists.

### 3.2 Classification

**§3 Backup and recovery: NOT VERIFIED**.

---

## 4. Migration execution readiness

### 4.1 Plan completeness

| Item | Source | Classification |
| ---- | ------ | -------------- |
| Batch `0015`, `015`, `0016`, `016` | `BOMI-IMPL-017-MIGRATION-EXECUTION-PLAN-001.md` §1 | **PASS** |
| Pre-migration checklist | Execution plan §3 | **PASS** (documented); staging ticks **NOT VERIFIED** |
| Apply order | §1 table | **PASS** |
| Post-migration schema checks | §4–§5 | **PASS** (documented) |
| RLS / tenant isolation | §5 + disposable matrices | **PASS** (local); staging **NOT VERIFIED** |
| Workflow grant regression after `0016` | §5; WP02 matrix | **PASS** (disposable); staging **NOT VERIFIED** |
| Audit / append-only | WP01/WP04 disposable | **PASS** (local); staging **NOT VERIFIED** |
| Rollback + post-rollback | §6 + `rollback-0016-platform.sql` + harness | **PASS** (local disposable) |
| Logging / evidence capture | This preflight + post-apply runbook (ops) | **PARTIAL** — template only |

### 4.2 Local rollback evidence (retained)

| Drill | Document | Result | Limitation |
| ----- | -------- | ------ | ---------- |
| Onboarding apply → teardown → re-apply | `BOMI-IMPL-017-LOCAL-ROLLBACK-REHEARSAL-001.md` | **PASS** | Not staging; not full `0016` platform in same drill |
| Full `0016` platform rollback + re-apply | `BOMI-IMPL-017-0016-FULL-ROLLBACK-VERIFICATION-001.md` | **PASS** | Docker PG 16 only; onboarding teardown **not** independently re-run beyond rehearsal `001` |

### 4.3 Pre-migration verification (maintainer workstation — optional, already used)

- `pnpm test:onboarding-wp04` — WP04 acceptance basis (**PASS** per package closure review).
- Disposable apply scripts: WP01/WP02 matrices (**PASS**).

### 4.4 Post-migration verification (staging — proposed, not executed)

From execution plan §5, plus after `0016`:

- Export / count `workflow_permission_grants` by `scope_type` (detect invalid tenant rows pre/post).
- `bomi.current_actor_holds_workflow_permission` smoke for business + tenant scopes.
- Cross-tenant `SELECT` on `onboarding_sessions` as `bomi_app`.
- Confirm no new `PUBLIC` grants on onboarding objects.
- Run hosted assurance plan **after** migration authorisation (separate gate).

### 4.5 Classification

**§4 Execution readiness: PASS** for **documentation and local disposable proof**; **NOT VERIFIED** for **staging execution**.

---

## 5. Pooler and hosted configuration assessment

### 5.1 Documented architecture (not staging-proven)

| Topic | Documented expectation | Staging proof |
| ----- | -------------------- | ------------- |
| Runtime path | Prisma / Nest → **pooler** as `bomi_login` → `SET LOCAL ROLE bomi_app` (`ADR-003`, `rls-and-authorisation.md`) | **NOT VERIFIED** |
| Migration path | **Separate** privileged connection; not `bomi_app` (`ADR-006`) | **NOT VERIFIED** |
| Session GUCs | `set_config('bomi.tenant_id', …, true)` transaction-local; actor + tenant required for RLS | **NOT VERIFIED** on Supavisor |
| Pooling mode risk | Transaction pooling can break session-level assumptions; `openAuthorisedSession` uses transaction-local settings (`session-lifecycle.mjs` locally) | **NOT VERIFIED** hosted |
| Context leakage | Reused connections must reset role/GUCs (`openAuthorisedSession` clears on return) | **NOT VERIFIED** on pooler |
| RLS under pooler | Same policies as disposable; behaviour must be validated per `BOMI-PLATFORM-OPERATIONALISATION-GOVERNANCE.md` R9 programme | **NOT VERIFIED** |

### 5.2 Explicit non-inference

Disposable Docker **54329 / 54344 / 54345** results **do not** establish Supabase/Supavisor correctness (`BOMI-IMPL-017-HOSTED-ASSURANCE-PLAN-001.md` §4).

### 5.3 Classification

**§5 Pooler/GUC: NOT VERIFIED** on staging.

---

## 6. Security and operational risks

| Risk | Severity | Mitigation status |
| ---- | -------- | ----------------- |
| No staging target → wrong DB / prod touch | Critical | **Mitigated by STOP**; identity gate failed |
| `0016` grant CHECK + nullable `scope_id` | High | Local **PASS**; staging grant inventory **NOT VERIFIED** |
| Partial migration apply | High | Single batch + checklist; ops discipline |
| Pooler drops GUCs / role | High | R9 programme **OPEN**; staging probe **NOT VERIFIED** |
| Rollback failure | Medium | PITR/backup **NOT VERIFIED**; manual rollback locally **PASS** |
| IMPL-002 actor impersonation if DB cred leaked | Medium | Secrets discipline (`ADR-010`); staging creds **not issued** in repo |
| R9 / RES-1–8 / `authority_limits` | Programme | **OPEN** — not blockers for SQL batch alone but block package closure |
| Long DDL locks | Low | Schedule window; low row counts on new tables |

---

## 7. Unresolved blockers (staging migration execution)

1. **No provisioned, documented Supabase staging project** (§1 **FAIL**).
2. **No staging baseline catalogue evidence** (§2 **NOT VERIFIED**).
3. **No backup / restore / PITR evidence** (§3 **NOT VERIFIED**).
4. **No hosted pooler + GUC + RLS verification** (§5 **NOT VERIFIED**; **R9 OPEN** per IMPL-014 acceptance).
5. **Owner authorisation** for staging DDL still **NOT** granted (governance).
6. **Hosted assurance** (`BOMI-IMPL-017-HOSTED-ASSURANCE-PLAN-001.md`) **NOT EXECUTED** — post-migration package closure gap.

---

## 8. Proposed migration execution steps (when §1–3 satisfied)

**Prerequisites:** Owner names staging project; migration role credentials in secret store only; maintenance window; backup snapshot recorded in ops log.

| Phase | Action |
| ----- | ------ |
| P0 | Run §2.2 read-only queries; archive results |
| P1 | Confirm backup timestamp (dashboard) / optional manual snapshot export |
| P2 | `pnpm test:onboarding-wp04` **PASS** on CI or maintainer machine |
| P3 | Apply `0015_onboarding_foundation.sql` |
| P4 | Apply `015_onboarding_rls.sql` |
| P5 | Apply `0016_onboarding_wp02_enforcement.sql` |
| P6 | Apply `016_onboarding_wp02_enforcement_rls.sql` |
| P7 | Post-migration catalogue checks (execution plan §5 + §2.2 inverted expectations) |
| P8 | Workflow grant regression sample on staging data |
| P9 | `bomi_app` cross-tenant probes |
| P10 | Capture evidence bundle; **do not** claim package acceptance without owner decision |

**Rollback (if authorised):** Execution plan §6; platform inverse per `scripts/database/rollback-0016-platform.sql` + `0005`/`0015` function bodies; onboarding teardown order as rehearsal `001`. Re-verify with read-only catalogue queries.

---

## 9. Owner handback (concise)

| Question | Answer |
| -------- | ------ |
| Is staging identified? | **No** — environments.md and infra placeholders state staging is **not created**; no Supabase URL in non-secret env classification. |
| Does staging match migration baseline? | **Unknown** — not inspectable without a designated project. |
| Is backup/recovery proven? | **No** — no project, no backup evidence, no restore rehearsal. |
| Is the migration **plan** ready? | **Yes** — batch, order, local rollback evidence, and checklists are in repo. |
| Is hosted pooler/RLS proven? | **No** — R9 / hosted assurance outstanding. |
| Authorise staging migration **now**? | **NOT READY** — provision staging + baseline read-only verification + backup evidence + owner execution authorisation required first. |

**Next owner decisions (suggested order):**

1. **DONE:** Approve **Supabase Free** `bomi-staging` — see `HOSTED-APPROVAL-REQUEST-001.md` §8.
2. `supabase login`; provision Free project; publish **non-secret** identity in `infrastructure/staging/README.md`.
3. Apply **accepted baseline `0001`–`0014`** if head check requires; run **§2.2** preflight on hosted DB.
4. Record **manual backup** (`npm run db:hosted-free-backup`) pre/post onboarding.
5. Execute onboarding + hosted assurance per runbook; amend preflight **002** with evidence.

**Explicitly not done in this preflight:** staging SQL, migration apply, credential changes, git operations, hosted assurance, package acceptance.
# BOMI-IMPL-017 — Full `0016` Platform Rollback Verification 001

**Date:** 7 December 2026. **Authorisation:** Owner — local/disposable only (narrow scope; closes gap in `BOMI-IMPL-017-LOCAL-ROLLBACK-REHEARSAL-001.md` §7).  
**Harness:** `scripts/database/impl017-0016-full-rollback-verification.mjs`  
**Inverse DDL:** `scripts/database/rollback-0016-platform.sql`  
**Classification:** **PASS** (disposable PostgreSQL 16; **not** staging/production/shared).

**Related (unchanged):** `BOMI-IMPL-017-LOCAL-ROLLBACK-REHEARSAL-001.md` — onboarding teardown drill remains **PASS** as recorded.

---

## 1. Environment and baseline

| Item | Value |
| ---- | ----- |
| Infrastructure | Disposable Docker `postgres:16-alpine` |
| Container | `bomi-impl017-0016-rollback` (created and **destroyed** each run) |
| Bind | `127.0.0.1:54345` only |
| Database | `impl017_0016_verify` (throwaway) |
| Credentials | Local `postgres` / `postgres` on loopback |
| Shared/staging/production | **None** |

**Baseline apply** (same accepted pre-onboarding stack as local rehearsal): migrations `0001`–`0014`, policies `001`–`014`, `002_subject_identity`, `002_bomi_login`; then onboarding **`0015`** + policy **`015`** (no `0016` yet).

---

## 2. Migration and rollback sequence

| Step | Artefact | Purpose |
| ---- | -------- | ------- |
| A | Baseline + `0015` + `015` | Catalogue “pre-`0016`” platform + onboarding foundation |
| B | Seed tenant, `bootstrap_grant_administrator` at **business** + **tenant** scope, business-scope `workflow.submit` grant | Grant behaviour probes |
| C | `0016_onboarding_wp02_enforcement.sql` + `016_onboarding_wp02_enforcement_rls.sql` | Post-`0016` platform + policy state |
| D | **Full platform rollback** (harness `restorePre0016Functions`): | |
| D1 | `CREATE OR REPLACE` `bomi.current_actor_holds_workflow_permission` from `0005_workflow.sql` | Restore pre-`0016` helper semantics |
| D2 | `CREATE OR REPLACE` `enforce_onboarding_review`, `onboarding_submit_revision`, `enforce_onboarding_revision_write` from `0015_onboarding_foundation.sql` | Restore pre-`0016` onboarding enforcement bodies |
| D3 | `rollback-0016-platform.sql` | Drop `0016` indexes; delete tenant-scope workflow grants; restore CHECK + `scope_id NOT NULL` |
| D4 | `REVOKE ALL` / `GRANT EXECUTE` on `current_actor_holds_workflow_permission` to `bomi_app` | Match `0005` privilege posture |
| E | Re-apply `0016` + `016` | Repeatability after rollback |

Onboarding tables and policies **`015`/`016`** are **not** dropped in this drill (platform rollback only; distinct from onboarding teardown in rehearsal `001`).

---

## 3. Catalogue objects inspected

| Object | Inspection |
| ------ | ------------ |
| `workflow_permission_grants_scope_type_check` | `pg_get_constraintdef` |
| `workflow_permission_grants.scope_id` | `information_schema.columns.is_nullable` |
| `bomi.current_actor_holds_workflow_permission` | `pg_get_functiondef` |
| Routine privileges on helper | `information_schema.routine_privileges` |
| Partial unique indexes from `0016` | `pg_indexes` |
| `workflow_permission_grants` RLS | `pg_class.relrowsecurity`, `relforcerowsecurity` |
| `onboarding_*` tables (5) | Count + RLS/FORCE after rollback |
| Grant rows | `COUNT(*)` per seeded tenant |

---

## 4. Constraint definitions (catalogue)

### 4.1 Pre-`0016` (after `0015` + `015`, before `0016`)

```text
CHECK ((scope_type = ANY (ARRAY['legal_entity'::text, 'business'::text, 'brand'::text, 'branch'::text, 'location'::text])))
scope_id: NOT NULL
```

Tenant-scope workflow grants: **invalid** (insert fails — observed `scope_id` NOT NULL violation).

### 4.2 Post-`0016` apply

```text
CHECK (scope_type IN ('tenant','legal_entity','business','brand','branch','location')
  AND ((scope_type='tenant' AND scope_id IS NULL) OR (scope_type<>'tenant' AND scope_id IS NOT NULL)))
scope_id: nullable YES
Indexes: workflow_permission_grants_tenant_workflow_approve_one_active,
         onboarding_reviews_one_decision_per_revision_reviewer
```

Tenant-scope `workflow.submit` grant insert: **valid** (harness **PASS**).

### 4.3 After full platform rollback (step D)

Constraint definition **matches pre-`0016` byte-normalised** (**PASS**).  
`scope_id NOT NULL` restored (**PASS**).  
`0016` partial indexes **absent** (count **0**, **PASS**).

### 4.4 After re-apply `0016` + `016` (step E)

Post-rollback constraint **matches** first post-`0016` apply (**PASS**).

---

## 5. Helper function semantics and privileges

### 5.1 Pre-`0016` (`0005`)

- `scope_id` match: equality (`access_grant.scope_id = current_actor_holds_workflow_permission.scope_id`).
- No tenant-only `scope_id IS NULL` rule.

### 5.2 Post-`0016`

- `scope_id IS NOT DISTINCT FROM` plus `(scope_type <> 'tenant' OR access_grant.scope_id IS NULL)`.

### 5.3 After rollback

- Catalogue definition again uses **equality** and **does not** contain `IS NOT DISTINCT FROM` (**PASS** — `0005` semantics).
- Privileges: `bomi_app:EXECUTE`, `postgres:EXECUTE` **unchanged** pre vs post-rollback (**PASS**).

Onboarding helpers (`enforce_onboarding_review`, `onboarding_submit_revision`, `enforce_onboarding_revision_write`) restored from **`0015` sources** via harness re-apply (not onboarding teardown). WP02-specific enforcement in `0016` bodies is intentionally reverted during rollback step D2.

---

## 6. Test cases and results

| Phase | Test | Result |
| ----- | ---- | ------ |
| Pre-`0016` | `current_actor_holds_workflow_permission('workflow.submit','business',…)` for seeded member | **PASS** (`true`) |
| Pre-`0016` | Insert tenant-scope workflow grant (`scope_id` NULL) | **PASS** rejected |
| Post-`0016` | Catalogue tenant in CHECK + nullable `scope_id` + both indexes | **PASS** |
| Post-`0016` | Tenant-scope workflow grant insert | **PASS** accepted |
| Rollback | Constraint / NOT NULL / helper / indexes | **PASS** (see §4–5) |
| Post-rollback | Business grant count unchanged (tenant rows deleted by rollback SQL) | **PASS** (before=1, after=1) |
| Post-rollback | Business `workflow.submit` still held | **PASS** |
| Post-rollback | Tenant grant insert rejected again | **PASS** |
| Post-rollback | Five `onboarding_*` tables remain; RLS+FORCE | **PASS** |
| Post-rollback | `workflow_permission_grants` RLS+FORCE | **PASS** |
| Post-rollback | Cross-tenant `SELECT` on `onboarding_sessions` as `bomi_app` | **PASS** (count 0) |
| Re-apply | `0016` constraint matches prior post-`0016` state | **PASS** |

**Harness summary line:** `0016 FULL PLATFORM ROLLBACK LOCAL: 0 FAIL` — exit code **0**.

**Grant administration:** Seeding uses `bootstrap_grant_administrator` (business + tenant `access.manage_grants`) and `bomi_app` grant writes per `0006` / `0013` `enforce_grant_administration` (not superuser bypass).

---

## 7. Regression scope

| Area | This verification | Elsewhere |
| ---- | ----------------- | --------- |
| Full `0016` platform DDL + helper inverse | **PASS** (this doc) | — |
| Onboarding table teardown + re-apply | **NOT VERIFIED** here | Rehearsal `001` **PASS** |
| WP02 disposable tenant-reviewer matrix | **NOT re-run** | WP04 evidence **PASS** |
| General workflow task engine (non-onboarding) | **NOT VERIFIED** | Pre-existing coverage |
| Hosted pooler / GUC session behaviour | **NOT VERIFIED** | `R9` / hosted assurance plan |

---

## 8. Failed or inconclusive checks

| Check | Status |
| ----- | ------ |
| All harness assertions in §6 | **PASS** |
| Staging/shared execution | **NOT VERIFIED** (out of scope) |
| Byte-identical onboarding function bodies vs fresh `0015` only install | **NOT VERIFIED** (restored from same SQL extract as migration file) |

---

## 9. Remaining limitations

1. Local Docker only — does not satisfy staging migration or hosted assurance gates.
2. Rollback is **manual harness sequence**, not a single shipped “down” migration artefact in repo (inverse split: SQL file + function re-apply).
3. Production grant inventories with many tenant-scope rows must run `DELETE … scope_type = 'tenant'` (in `rollback-0016-platform.sql`) before `SET NOT NULL` — exercised with seeded tenant grant only.
4. **IMPL-017** package remains **PACKAGE NOT ACCEPTED**; **R9**, **RES-1–8**, **`authority_limits`**, repo Prettier drift — **unchanged OPEN**.

---

## 10. Classification and next gate

| Item | Classification |
| ---- | -------------- |
| Full `0016` platform rollback on disposable PostgreSQL 16 | **PASS** |
| Staging / shared / production | **NOT VERIFIED** |

**Next owner approval gate:** Staging migration authorisation (`0015`–`016` batch) per `BOMI-IMPL-017-MIGRATION-EXECUTION-PLAN-001.md`, then hosted assurance per `BOMI-IMPL-017-HOSTED-ASSURANCE-PLAN-001.md`.

---

## Appendix — harness log (final run)

```text
PASS | summary | 0016 FULL PLATFORM ROLLBACK LOCAL: 0 FAIL (not staging/production)
```

(Full line-by-line log: final run of `node scripts/database/impl017-0016-full-rollback-verification.mjs`, 7 Dec 2026.)
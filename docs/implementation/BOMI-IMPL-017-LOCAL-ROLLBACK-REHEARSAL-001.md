# BOMI-IMPL-017 — Local Rollback Rehearsal 001

**Date:** 7 December 2026. **Authorisation:** Owner — local/disposable only (`BOMI-IMPL-017-MIGRATION-EXECUTION-PLAN-001.md`).  
**Harness:** `scripts/database/impl017-local-rollback-rehearsal.mjs`  
**Result:** **PASS** (local disposable; **not** staging/production/shared).

---

## 1. Environment and isolation evidence

| Item | Value |
| ---- | ----- |
| Infrastructure | **Disposable** Docker `postgres:16-alpine` |
| Container | `bomi-impl017-rollback-rehearsal` (created and **destroyed** each run) |
| Host bind | `127.0.0.1:54344` only |
| Database | `impl017_rehearsal` (throwaway) |
| Credentials | Local `postgres` / `postgres` on loopback — **not** staging/production |
| Shared/hosted access | **None** — STOP boundary respected |

---

## 2. Database baseline

Pre-onboarding apply (accepted baseline through `0014` + policies `001`–`014` + `002_subject_identity` + `002_bomi_login`):

| Check | Result |
| ----- | ------ |
| `onboarding_*` tables | **0** |
| `tenants` count (pre-seed) | **0** |

---

## 3. Migration sequence and apply results

| Step | Artefact | Result |
| ---- | -------- | ------ |
| Baseline | `0001`–`0014` migrations + `001`–`014` RLS + identity/login roles | **PASS** (all files applied) |
| 1 | `0015_onboarding_foundation.sql` | **PASS** |
| 2 | `015_onboarding_rls.sql` | **PASS** |
| 3 | `0016_onboarding_wp02_enforcement.sql` | **PASS** |
| 4 | `016_onboarding_wp02_enforcement_rls.sql` | **PASS** |

Post-apply schema: **5** onboarding tables; each **RLS + FORCE RLS** on table relations (`onboarding_sessions`, `onboarding_revisions`, `onboarding_references`, `onboarding_sources`, `onboarding_reviews`).

---

## 4. Pre/post verification

| Phase | Verification | Result |
| ----- | ------------ | ------ |
| Pre | No onboarding tables before `0015` | **PASS** |
| Post-apply | Five tables + FORCE RLS on all | **PASS** |
| Post-rollback | Zero onboarding tables; `tenants` preserved (count **2** after seed) | **PASS** |
| Post-repeat | Re-apply `0015`–`016`; five tables restored | **PASS** |

---

## 5. Workflow grant regression (after `0016`)

| Test | Result |
| ---- | ------ |
| `bootstrap_grant_administrator` + tenant-scope `workflow.submit` grant (`scope_id` **NULL**) | **PASS** |
| `bomi.current_actor_holds_workflow_permission('workflow.submit','tenant',NULL)` | **PASS** (`true`) |

**NOT VERIFIED in this rehearsal:** Full non-onboarding workflow task matrix across all scope types (disposable WP02 matrix covers separately).

---

## 6. Transactional and RLS behaviour

| Test | Result |
| ---- | ------ |
| `bomi.onboarding_submit_revision` with `workflow.submit` enforced | **PASS** |
| Cross-tenant `SELECT` on `onboarding_sessions` as `bomi_app` (foreign tenant data) | **PASS** (count **0**) |

---

## 7. Rollback execution evidence

Executed **onboarding teardown** (policies dropped, five tables `CASCADE`, onboarding functions dropped, partial indexes from `0016` dropped):

- **PASS** — onboarding objects removed.
- **LIMITATION:** **Full `0016` rollback** (restore pre-`0016` `workflow_permission_grants` CHECK and `current_actor_holds_workflow_permission` from `0005` only) was **NOT VERIFIED** in this rehearsal. Tenant-scope grant rows may remain after teardown; acceptable for **onboarding-only** rollback drill. Production rollback of `0016` requires a **separate DBA script** (see migration review M-02/M-03).

---

## 8. Recovery and integrity

| Check | Result |
| ----- | ------ |
| Core `tenants` table readable after rollback | **PASS** |
| No orphaned onboarding tables | **PASS** |
| Second apply of `0015`–`016` on same DB | **PASS** (repeatability) |

Container **removed** after run — no persistent local state.

---

## 9. Failed tests and remediation

| Run | Issue | Remediation |
| --- | ----- | ----------- |
| First run | Schema query counted indexes as relations; grant seed without `bootstrap_grant_administrator` | Fixed harness: `relkind='r'` filter; WP02-aligned grant bootstrap |
| Second run | Undefined variable in cross-tenant probe | Fixed |
| **Final run** | — | **0 FAIL**; exit code **0** |

---

## 10. Remaining limitations and next approval gate

**Limitations (not waived):**

- Local Docker **≠** Supabase/pooler GUC behaviour (**NOT VERIFIED** for hosted).
- Rollback rehearsal **≠** staging/production assurance.
- **R9**, **RES-1–8**, **`authority_limits`**, repo Prettier drift — **unchanged OPEN**.
- **IMPL-017** remains **PACKAGE NOT ACCEPTED**.

**Recommendation — next owner approval gate:**

**Authorise staging migration apply** (`0015`–`016`) per `BOMI-IMPL-017-MIGRATION-EXECUTION-PLAN-001.md` §9 option (2), followed by **hosted assurance** per `BOMI-IMPL-017-HOSTED-ASSURANCE-PLAN-001.md`.

Local rehearsal success **does not** authorise staging execution.
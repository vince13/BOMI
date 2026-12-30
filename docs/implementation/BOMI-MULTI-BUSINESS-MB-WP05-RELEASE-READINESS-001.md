# MB-WP05 — Hosted migration release readiness (Multi-Business)

**Date:** 31 December 2026  
**Mandate:** Release preparation only — **no hosted DDL/DML, backup, or deploy executed**  
**Baseline:** [Hosted ledger review](./BOMI-MULTI-BUSINESS-HOSTED-MIGRATION-LEDGER-REVIEW-001.md) (31 Dec 2026)  
**Tranche:** 3.2 accepted (local/disposable scope)

---

## Executive verdict: **CONDITIONAL GO**

The multi-business hosted migration **bundle** (0092 + 0094 + 0093) is **suitable for a separately authorised staging apply** after the conditions below are met. This is **not** authorisation to apply.

| Condition | Required before execution |
|-----------|---------------------------|
| Named pre-apply backup verified restorable | Owner/ops |
| `HOSTED_EXECUTION_APPROVED=1` on apply scripts | Owner |
| **Recommended sequence** `0092 → 0094 → 0093` in one controlled window | Release ticket |
| Post-apply verify trio + `pnpm test:multi-business-tranche3` against staging API | Engineering |
| API + PWA deploy **after** all three verifications pass | Owner deploy decision |

**Sequence note:** The draft `0094 → 0092 → 0093` is **partially validated** — **0092 must precede 0093** (RLS policies reference `shared.initiate_business_activation`). **0094** may run before or after **0092** at DDL level; **recommended order is 0092 → 0094 → 0093** so permission catalogue exists before activation testing and before 0093 RLS goes live.

**Not a GO for:** production, partial app deploy ahead of schema, or applying without backup.

---

## Mandatory acceptance gates

| Gate | Requirement | Status | Evidence |
|------|-------------|--------|----------|
| **A — Baseline** | Hosted vs repo divergence documented | **Pass** | [Ledger review](./BOMI-MULTI-BUSINESS-HOSTED-MIGRATION-LEDGER-REVIEW-001.md); §3 below |
| **B — Dependencies** | Order proven from SQL | **Pass** | §4 dependency graph |
| **C — Security** | No unresolved critical DEFINER/RLS issue | **Pass** (staging) | §6; known high-trust DEFINERs documented |
| **D — Correction** | 0094 corrects hosted 0021 divergence | **Conditional pass** | §5 — core functions yes; `enforce_grant_administration` trigger not in 0094 |
| **E — Recovery** | Actionable backup/containment plan | **Pass** (plan only) | §8 — no backup taken in this mandate |
| **F — Verification** | Reproducible schema/API/PWA checks | **Conditional pass** | §9 — PWA programme incomplete (Tranche 3.3) |
| **G — Compatibility** | App matches post-migration schema | **Pass** (code review) | §10 |
| **H — Owner decision** | Full package for explicit approval | **Pass** | §12 checklist |

---

## 1. Hosted baseline (Gate A)

| Layer | State |
|-------|--------|
| Postgres | **17.12** (staging) |
| Forms/procurement | Through **0091** (verify scripts OK) |
| Multi-business | **Pre-0092** |
| **0021** | Applied **10 Dec 2026** — **legacy** function bodies on hosted |
| **0023** | Applied **12 Dec 2026** — INSERT `provisioned_by` guard **matches** reconcile; trigger **lacks** repo `model_a_starter_grants` shortcut block (see §5.3) |
| **0092 / 0093 / 0094** | **Not applied** (`verify` **fail**) |

**Ledger model:** No BOMI SQL migration ledger table — fingerprints + register + verify scripts.

**Pre-apply fingerprints (hosted):**

| Function | MD5 (hosted) | `initiate_path` | `model_a_starter` fn |
|----------|--------------|-----------------|----------------------|
| `onboarding_activation_grant_allowed` | `d67b1e30…` | false | n/a |
| `grant_write_allowed` | `f3905446…` | false | false |
| `model_a_starter_self_grant_allowed` | — | absent | — |

---

## 2. WP01 — Dependency and execution order

### 2.1 Dependency graph

```mermaid
flowchart TB
  subgraph hosted_prereq [Hosted prerequisites satisfied]
    H0091[Through 0091 forms/procurement]
    H0023[0023 applied - grant trigger base]
    H0021old[0021 applied - legacy grant helpers]
  end

  M0092[0092 permissions + actor_may_operate v1 + authorised_operating_contexts v1]
  M0094[0094 onboarding + model_a_starter + grant_write replace]
  M0093[0093 scope_business_id + replaces actor_may_operate/contexts + activation table + DEFINER provision/audit]

  H0091 --> M0092
  H0023 --> M0094
  H0021old --> M0094
  M0092 --> M0093
  M0094 --> M0093
  M0092 -.->|runtime initiate grants| M0094
```

### 2.2 Object-level dependencies

| Migration | Depends on (must exist) | Introduces |
|-----------|------------------------|------------|
| **0092** | `permissions`, `tenants`, `businesses`, `access_permission_grants`, `bomi.current_*` helpers | 2 permission rows; `actor_may_operate_business` (exact business grant); `authorised_operating_contexts` (DEFINER) |
| **0094** | `permissions` table (row optional at CREATE); `access_permission_grants`; existing grant triggers | `model_a_starter_self_grant_allowed`; replaces 3 grant helpers |
| **0093** | **0092 permission codes** for RLS `WITH CHECK`; org hierarchy tables for `scope_business_id`; audit pipeline | Replaces `actor_may_operate_business` & `authorised_operating_contexts`; `scope_*` functions; `business_activation_requests` + RLS; DEFINER `record_business_activation_audit`, `provision_independent_tenant_for_initiator` |

### 2.3 Order questions (mandated)

1. **0094 before 0092/0093 at DDL?** **Yes** — `CREATE OR REPLACE` does not require permission rows to exist. **Runtime** Model A needs **0092** catalogue + grants before activation smoke.
2. **Referenced objects at execution point?** **Yes** for hosted through 0091 — all base tables and `bomi_app` role exist.
3. **0092 → 0093 prerequisites?** **Yes** — 0093 policies reference `shared.initiate_business_activation` in `permissions` (inserted in 0092).
4. **0093 invalidate 0094?** **No** — 0093 does not replace `onboarding_activation_grant_allowed`, `model_a_starter_self_grant_allowed`, or `grant_write_allowed`.
5. **0093 vs 0092 functions?** **0093 replaces** `actor_may_operate_business` and `authorised_operating_contexts` with descendant-scope versions — **expected**; not a conflict with 0094.
6. **Transactions / locks:** Apply scripts issue **one** `client.query(entire file)` — PostgreSQL commits per statement unless file contains `BEGIN`. None in 0092/0093/0094. Brief `ACCESS EXCLUSIVE` unlikely; `CREATE OR REPLACE FUNCTION` + `CREATE TABLE` are short. **Partial state** if script aborts mid-file: **possible** — use backup + re-run idempotent remainder after fix.
7. **Idempotency:** `ON CONFLICT DO NOTHING` (permissions); `CREATE OR REPLACE` (functions); table `CREATE` once — re-run 0093 after partial fail may need manual cleanup if table half-created (unlikely on empty DB).

### 2.4 **Recommended execution sequence (validated)**

```text
1. Pre-apply backup (owner)
2. 0092_multi_business_operating_context.sql
3. 0094_model_a_activation_grant_reconciliation.sql
4. 0093_multi_business_scope_and_provisioning.sql
5. Verify: db:verify-multi-business-0092, -0094, -0093
6. Schema fingerprint: hosted-migration-ledger-review.mjs
7. API: pnpm test:multi-business-tranche3 (staging DATABASE_URL_*)
8. Deploy API + PWA (after step 5–7 pass)
```

**Revision to prior proposal:** Prefer **0092 → 0094 → 0093** over **0094 → 0092 → 0093** for operational smoke between steps. **Reject** applying **0093 before 0092**.

---

## 3. WP02 — Migration 0094 forward correction

### 3.1 Function comparison

| Function | Hosted today | Repo `0021` / disposable | After **0094** on hosted |
|----------|--------------|--------------------------|---------------------------|
| `onboarding_activation_grant_allowed` | `workflow.approve` only | OR `shared.initiate_business_activation` grant | **Matches repo 0021 / 0094** |
| `model_a_starter_self_grant_allowed` | **Missing** | GUC + initiate grant EXISTS | **Created** |
| `grant_write_allowed` | No model_a OR branch | `model_a_starter_self_grant_allowed` OR … | **Matches repo** |

**Permission handling:** 0094 **does not INSERT** `shared.initiate_business_activation` — **0092** does. Until 0092, initiate EXISTS clauses are false at runtime (safe).

### 3.2 Behavioural checks (design)

| Check | After 0092+0094 |
|-------|-----------------|
| Model A starter `inventory.read` / `workforce.read` via app | `grant_write_allowed` → `model_a_starter_self_grant_allowed` when GUC set (Disposable Tranche 3 Gate A) |
| Unauthorised users | Unchanged — triggers + `grant_write_allowed` deny |
| Tenant isolation | No RLS relaxation in 0094 |
| Duplicate activation audit | Unchanged — `record_business_activation_audit` in **0093** |

### 3.3 What 0094 does **not** correct

| Gap | Impact | Mitigation |
|-----|--------|------------|
| **`bomi.enforce_grant_administration` trigger body** | Hosted trigger lacks repo **inventory/workforce starter shortcut** block (uses `model_a_starter_grants` + initiate permission) | **Low** if `grant_write_allowed` path works (app uses standard insert path). Disposable tests pass without requiring shortcut-only path. Optional future **0095** to `CREATE OR REPLACE` trigger from current `0023` tail for parity. |
| **Full `0021` file re-apply** | Would be improper | **Forbidden** — use 0094 only |

**Gate D:** **Conditional pass** — 0094 demonstrably fixes the **documented 0021 function divergence**; trigger shortcut documented as non-blocking residual.

---

## 4. WP03 — SECURITY DEFINER and RLS (0092–0094)

### 4.1 Function matrix

| Function | Migration | DEFINER | search_path | Grants (execute) | Escalation notes |
|----------|-----------|---------|-------------|------------------|------------------|
| `authorised_operating_contexts` | 0092 → **replaced 0093** | **Yes** | `pg_catalog, public` | `bomi_app` | Arg is user account id — API passes session actor only |
| `actor_may_operate_business` | 0092 → **0093** | No | fixed | `bomi_app` | Uses session GUC tenant |
| `scope_business_id` | 0093 | No | fixed | `bomi_app` | Read-only resolver |
| `scope_within_operating_business` | 0093 | No | fixed | `bomi_app` | Denies tenant/legal_entity under business GUC |
| `actor_may_view_group_reporting` | 0093 | No | fixed | `bomi_app` | Tenant-scoped permission only |
| `record_business_activation_audit` | 0093 | **Yes** | `pg_catalog, public` | `bomi_app` only | Whitelisted action; row-validated; idempotent |
| `provision_independent_tenant_for_initiator` | 0093 | **Yes** | `pg_catalog, public` | `bomi_app` only | Requires initiate grant; creates tenant + membership |
| `onboarding_activation_grant_allowed` | 0094 | No | `pg_catalog` | (existing) | GUC-gated activation window |
| `model_a_starter_self_grant_allowed` | 0094 | No | `pg_catalog, public` | `bomi_app` | Read-only starter codes; GUC-bound business id |

### 4.2 RLS — `business_activation_requests` (0093)

| Policy | Rule |
|--------|------|
| SELECT | Host tenant member; initiator or `access.manage_grants` |
| INSERT | Initiator; **must hold** `shared.initiate_business_activation` at tenant scope |
| UPDATE | Initiator or grant admin |

**FORCE RLS** enabled. No DELETE policy for `bomi_app` (append-only lifecycle).

### 4.3 Connected boundary

Grant **INSERT** paths remain governed by `enforce_grant_administration` → `grant_write_allowed` / activation helpers. **No mandate change** to weaken RLS for migration convenience.

---

## 5. WP04 — Register and evidence reconciliation

See **[proposed register amendments](./BOMI-MIGRATION-REGISTER-MB-PENDING-0090-0094.md)**.

**Post-apply fingerprint protocol:**

1. Run `node scripts/database/hosted-migration-ledger-review.mjs`.
2. Run `pnpm db:verify-multi-business-0092`, `-0094`, `-0093`.
3. Compare MD5 for `onboarding_activation_grant_allowed`, `grant_write_allowed` to disposable expected (capture after first staging apply into release ticket).
4. Archive JSON in `evidence/` (ops-controlled).

---

## 6. WP05 — Backup, recovery, containment (plan only)

| Item | Plan |
|------|------|
| **Target** | Hosted **staging** Postgres (Supabase project wired via ops `DATABASE_ADMIN_URL` — project ref documented in ops runbook, not in this repo) |
| **Backup** | Owner creates **named** snapshot before apply (pattern: `.local/backups/bomi-staging-pre-mb-009x-YYYYMMDD.dump` per prior storefront/forms applies) |
| **Verify backup** | Restore drill to disposable instance or Supabase clone — **owner responsibility** before execution |
| **Duration** | Estimate **&lt; 5 minutes** SQL apply + **&lt; 15 minutes** verify/API suite |
| **Impact** | Brief function replacements; no table rewrite on large tables except new `business_activation_requests` |
| **Failure stop** | Any verify script `fail` → **halt** deploy; do not route production traffic |
| **Transaction rollback** | Per-statement commit — **failed mid-0093** may require restore or DBA-forward fix |
| **Containment** | Keep API on prior build until verify trio + API tests pass; feature flags N/A — **schema gating** via missing functions causes hard errors if app deployed early |
| **Recovery owner** | Owner/ops restore; engineering re-runs verify runbook |

**No backup was created during MB-WP05.**

---

## 7. WP06 — Hosted verification runbook

### 7.1 Schema (per migration)

| Step | Command | Expect |
|------|---------|--------|
| 0092 | `MULTI_BUSINESS_0092_VERIFY_ONLY=1 pnpm db:verify-multi-business-0092` | `verify_ok` |
| 0094 | `MULTI_BUSINESS_0094_VERIFY_ONLY=1 pnpm db:verify-multi-business-0094` | `verify_ok` |
| 0093 | `MULTI_BUSINESS_0093_VERIFY_ONLY=1 pnpm db:verify-multi-business-0093` | `verify_ok` |
| Integrated | `node scripts/database/hosted-migration-ledger-review.mjs` | `inferred_head` post-0093; `permissions_initiate_and_group`: 2 |

### 7.2 Activation / operating context / regression

| Class | Command / scope |
|-------|-----------------|
| **API disposable suite** | `pnpm test:multi-business-tranche3` → **36/36** against staging DB URLs |
| **Activation** | Covered in tranche 3 HTTP specs (Model A gate) |
| **Operating context** | Tranche 2 + 3.2 cross-business denial |
| **Forms regression** | `pnpm db:verify-forms-0087` through `-0091` (re-run post-apply) |
| **PWA** | `PLAYWRIGHT_CHROME=chrome pnpm test:multi-business-pwa` — **2/2** local; extend in Tranche 3.3 |

**Separate reporting:** schema verify JSON · API test count · PWA count — do not merge.

### 7.3 Pre-migration hosted probe (31 Dec 2026)

| Script | Result |
|--------|--------|
| `db:verify-multi-business-0092` | **fail** (expected) |
| `db:verify-multi-business-0094` | **fail** (expected) |
| `db:verify-multi-business-0093` | **fail** (expected) |

---

## 8. WP07 — Application compatibility

### 8.1 Code dependencies (repository)

Multi-business artefacts are present at workspace **`HEAD` `c52a92e`** (storefront commit; MB files co-resident in monorepo):

- Migrations: `0092`, `0093`, `0094`
- API: `authorised-session.ts` (`actor_may_operate_business`, `authorised_operating_contexts`), `business-activation.controller.ts`, operating list filters
- PWA: `BusinessContextSwitcher`, `/api/session/operating-context`, `businesses/add` (requires `shared.initiate_business_activation`)

### 8.2 Pre-migration app on post-0092 schema

| State | Behaviour |
|-------|-----------|
| **Old app, new schema** | May ignore operating headers — **degraded** single-business |
| **New app, pre-0092 schema** | **Broken** — missing SQL functions → 5xx on session/operating routes |
| **Rule** | **Migrate first, deploy app second** |

### 8.3 Deployment manifest (candidate)

| Component | Candidate | Notes |
|-----------|-----------|-------|
| **Monorepo commit** | `c52a92e13623e2e6e486b449404698e42fe4c297` (or later owner-selected SHA containing 0092–0094 + API/PWA) | Verify MB paths at chosen SHA |
| **API (Render)** | Build from `apps/server` after migration verify | Requires `DATABASE_URL_APP`, JWT vars unchanged |
| **PWA (Vercel)** | Build from `apps/web` | `BOMI_API_URL` → staging API; operating cookie paths |
| **Env** | **No changes authorised in MB-WP05** | No new secrets |

---

## 9. Known limitations (deferrals)

- PWA scenarios 7–10 (Tranche 3.3)
- Commerce operational-read business scope
- Notification worker business GUC
- Optional `enforce_grant_administration` trigger parity (0095)
- Production environment — **out of scope**

---

## 10. Owner approval checklist (Gate H)

- [ ] Read ledger review + this MB-WP05 report
- [ ] Accept recommended order **0092 → 0094 → 0093**
- [ ] Authorise named staging backup + restore verification
- [ ] Set `HOSTED_EXECUTION_APPROVED=1` for apply window only
- [ ] Execute SQL apply (ops) + verify trio + ledger JSON archive
- [ ] Run `pnpm test:multi-business-tranche3` on staging
- [ ] Authorise API + PWA deploy **after** schema gates pass
- [ ] Update `BOMI-MIGRATION-REGISTER-001.md` from [pending amendments](./BOMI-MIGRATION-REGISTER-MB-PENDING-0090-0094.md)

---

## 11. Completion statement

**MB-WP05** completed as **release-readiness investigation and preparation only.** No hosted mutations, backups, deployments, credential changes, or git push occurred. **CONDITIONAL GO** for a **future owner-authorised** staging migration window subject to §Executive verdict conditions.

**Evidence paths:**

| Document / artefact |
|---------------------|
| `docs/implementation/BOMI-MULTI-BUSINESS-HOSTED-MIGRATION-LEDGER-REVIEW-001.md` |
| `docs/implementation/BOMI-MULTI-BUSINESS-MB-WP05-RELEASE-READINESS-001.md` (this file) |
| `docs/implementation/BOMI-MULTI-BUSINESS-MIGRATION-REGISTER-MB-PENDING-0090-0094.md` |
| `scripts/database/hosted-migration-ledger-review.mjs` |
| `scripts/database/apply-multi-business-0094-grant-reconciliation.mjs` |
| `database/migrations/0092_*.sql`, `0093_*.sql`, `0094_*.sql` |
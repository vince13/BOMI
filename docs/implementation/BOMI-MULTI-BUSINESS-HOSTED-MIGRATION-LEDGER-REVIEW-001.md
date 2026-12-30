# Hosted migration ledger review — Multi-Business readiness (0092 / 0093 / 0094)

**Date:** 31 December 2026  
**Mode:** Read-only (no DDL/DML, no ledger mutation)  
**Target:** Hosted staging Postgres (`DATABASE_ADMIN_URL` from local ops env)  
**Engine:** PostgreSQL **17.12** (aarch64 Linux; Supabase-class host)

---

## 1. Executive conclusion

| Question | Answer |
|----------|--------|
| Is there a machine migration ledger on hosted? | **No** for BOMI app migrations. Evidence is **schema fingerprints** + `BOMI-MIGRATION-REGISTER-001.md` + apply/verify scripts (same model as SC-INT-PRE-01). |
| Are **0021** / **0023** “new” migrations on hosted? | **No.** Both are **already applied** (Dec 2026). They must **not** be re-run as new files. |
| Does hosted **0021** match current **repository** `0021`? | **No.** Hosted retains the **original** activation grant path (`workflow.approve` only). Repo/disposable bundle includes **Tranche 3.1** corrections (`shared.initiate_business_activation`, `model_a_starter_self_grant_allowed`, extended `grant_write_allowed`). |
| Are **0092** / **0093** applied? | **No** — verify scripts fail; permissions and functions absent. |
| Is **0094** needed on hosted? | **Yes**, as a **forward** `CREATE OR REPLACE` correction — **not** as a substitute for re-editing `0021`/`0023` in place on hosted. |
| Inferred hosted head (forms / procurement) | **Through 0091** (0085–0091 markers and verify scripts pass). |
| Inferred hosted head (multi-business) | **Pre-0092** (no operating-context catalogue permissions or functions). |

**Owner decision support:** Safe to plan hosted multi-business DDL only after backup, explicit approval, and a single reviewed release unit. **MB-WP05** validates order **`0092 → 0094 → 0093`** (see [release readiness](./BOMI-MULTI-BUSINESS-MB-WP05-RELEASE-READINESS-001.md)) — not execution authority.

---

## 2. Methodology

### 2.1 Authoritative sources (in order)

1. **Live database** — `pg_get_functiondef`, `information_schema`, `pg_policies`, packaged verify scripts (`MULTI_BUSINESS_*_VERIFY_ONLY`, `FORMS_*_VERIFY_ONLY`).
2. **`docs/implementation/BOMI-MIGRATION-REGISTER-001.md`** — human evidence index (last bulk update **18 Dec 2026**; **0090/0091** applied on hosted **30 Dec 2026** per apply reports; register table rows may lag).
3. **Repository** `database/migrations/*.sql` — intended end state for **new** applies only; **already-applied** files (`0021`, `0023`) may differ from hosted bodies if corrected in-repo after apply.

### 2.2 Executable checks run (31 Dec 2026)

```bash
node scripts/database/hosted-impl-018-reconcile.mjs          # 0019–0023
pnpm db:verify-forms-0087                                    # OK
pnpm db:verify-forms-0088                                    # OK
pnpm db:verify-forms-0089                                    # (prior session)
pnpm db:verify-forms-0090                                    # OK
pnpm db:verify-forms-0091                                    # OK
MULTI_BUSINESS_0092_VERIFY_ONLY=1 pnpm db:verify-multi-business-0092   # FAIL
MULTI_BUSINESS_0093_VERIFY_ONLY=1 pnpm db:verify-multi-business-0093   # FAIL
node scripts/database/hosted-migration-ledger-review.mjs      # consolidated JSON
```

No `HOSTED_EXECUTION_APPROVED` apply scripts were run.

---

## 3. IMPL-018 chain (0019–0023) — hosted state

`hosted-impl-018-reconcile.mjs` result: **`ok: true`**, `impl_018_ddl_head: COMPLETE`, `next_apply: null`.

| Check | Hosted |
|-------|--------|
| `onboarding_activation_outcomes` + RLS | Present |
| `provision_tenant_login_membership` | Present |
| `onboarding_activation_grant_allowed` | Present (**legacy body**) |
| `0022` provision fix | Present |
| `0023` `enforce_grant_administration` INSERT guard | Present |

### 3.1 Critical divergence — `0021` (repo vs hosted)

**Hosted** `bomi.onboarding_activation_grant_allowed` (fingerprint `md5=d67b1e30…`, len 843):

- Requires `workflow.approve` at tenant scope.
- **Does not** reference `shared.initiate_business_activation`.
- **Does not** use `access_permission_grants` initiate path.

**Repository / disposable** `0021` (post–Tranche 3.1):

- Allows activation when actor holds **`workflow.approve` OR** tenant `shared.initiate_business_activation` grant.
- Defines **`model_a_starter_self_grant_allowed`** and wires it into **`grant_write_allowed`** and grant-administration triggers.

**Hosted:**

| Function | Present | Matches repo Tranche 3.1? |
|----------|---------|----------------------------|
| `model_a_starter_self_grant_allowed` | **No** | **No** |
| `grant_write_allowed` | Yes | **No** (no `model_a_starter` branch; md5 `f3905446…`) |

**Interpretation:** Hosted received **`0021` as applied 10 Dec 2026**. Subsequent **in-repository edits** to `0021_onboarding_activation_grants.sql` improved Model A/disposable tests but **did not automatically change hosted**. That is **migration-history divergence**, not duplicate migration IDs. **`0094`** exists precisely to reconcile hosted function bodies without re-running `0021` as a “new” migration.

### 3.2 `0023` — aligned

`enforce_grant_administration` includes the **`TG_OP = 'INSERT'`** bomi_app guard expected by reconcile (`mig_0023_provisioned_by_fix: true`). Repo and hosted are consistent on **0023 intent**; no re-apply of `0023` file required.

---

## 4. Forms / procurement head (0085–0091)

| Migration | Verify (hosted) | Notes |
|-----------|-----------------|-------|
| 0085 | `form_posting_attempts` table present | Dedicated verify script requires `HOSTED_EXECUTION_APPROVED` flag; table probe OK |
| 0086 | `form_instances_status_check` includes `posting_in_progress` | Status CHECK includes posting lifecycle |
| 0087 | `pnpm db:verify-forms-0087` **OK** | `linked_procurement_supplier_id` + scope columns; 11 linked rows |
| 0088 | `pnpm db:verify-forms-0088` **OK** | `address`, `phone`, `email`, `account_number`, `bank` |
| 0089 | `archived_at` column present | Aligns with register |
| 0090 | `pnpm db:verify-forms-0090` **OK** | |
| 0091 | `pnpm db:verify-forms-0091` **OK** | `procurement_suppliers_update` policy present |

**Gap vs register document:** Register narrative was last updated **18 Dec 2026**; **0090/0091** are on hosted per verify but may not yet appear as rows in the register table — ops should append register entries when convenient (documentation only).

---

## 5. Multi-business migrations (0092 / 0093 / 0094)

### 5.1 Hosted absence (verified)

| Artefact | Expected after 0092 | Expected after 0093 | Hosted |
|----------|--------------------|-----------------------|--------|
| Permission `shared.initiate_business_activation` | Yes | Yes | **Missing** |
| Permission `shared.view_group_reporting` | Yes | Yes | **Missing** |
| `bomi.authorised_operating_contexts` | Yes | Yes (replaced/extended) | **Missing** |
| `bomi.actor_may_operate_business` | Yes | Yes | **Missing** |
| `bomi.scope_within_operating_business` | — | Yes | **Missing** |
| `business_activation_requests` | — | Yes | **Missing** |
| `bomi.provision_independent_tenant_for_initiator` | — | Yes | **Missing** |

Verify output:

- `multi_business_0092_verify_fail` (`ok: false`)
- `multi_business_0093_verify_fail` (`ok: false`)

Existing `shared.*` permissions on hosted are **unrelated** commerce/payment codes (`shared.approve_payment`, `shared.delegate_authority`, etc.) — not multi-business catalogue entries.

### 5.2 `0094` role (forward correction)

| Property | Assessment |
|----------|------------|
| File | `database/migrations/0094_model_a_activation_grant_reconciliation.sql` |
| DDL style | **Idempotent** `CREATE OR REPLACE` functions only |
| Depends on | **0092** permission rows for initiate path at runtime (permission **inserted in 0092**, not 0094) |
| Replaces editing `0021` on hosted? | **Correct approach** — do **not** mutate applied migration history |
| Hides divergence? | **No** — this report documents divergence; 0094 is explicit reconciliation |

### 5.3 Dependency graph (hosted apply — proposal only, not approved)

```text
[Backup]
   → 0094 (function reconciliation vs current 0021-hosted)
   → 0092 (permissions + operating-context functions v1)
   → 0093 (scope resolution, activation table, DEFINER helpers, function updates)
   → App deploy with operating-context headers + verify:
        MULTI_BUSINESS_0092_VERIFY_ONLY=1 pnpm db:verify-multi-business-0092
        MULTI_BUSINESS_0093_VERIFY_ONLY=1 pnpm db:verify-multi-business-0093
        pnpm test:multi-business-tranche3
```

**Ordering caveat:** `0094` before `0092` ensures function bodies match disposable **before** permissions exist; `0092` must still run before production use of **`shared.initiate_business_activation`** in activation flows. Alternative: `0092` then `0094` then `0093` if ops prefer permissions first — both orders are **idempotent on functions**; team should pick one runbook and document in apply ticket.

### 5.4 Rollback / RLS (from prior security review)

- **0092/0093** are **additive** (new permissions, functions, `business_activation_requests`).
- Rollback = **restore pre-migration backup** (Supabase snapshot); dropping 0093 objects without restore risks function/table drift.
- **0094** rollback = prior function bodies (hosted legacy 0021) — only relevant if 0094 applied in isolation; prefer full backup restore for staging drills.

---

## 6. Security and forgery implications

| Topic | Finding |
|-------|---------|
| Starter grants on hosted today | **No** `model_a_starter_self_grant_allowed` — Model A self-grant path from disposable tests **is not enforced on hosted** until 0094 (+ 0092 permission catalogue). |
| Activation on hosted today | Still **workflow.approve–centric** activation grant helper — differs from Model A initiate-grant product design in repo. |
| Re-applying `0021` SQL file | **Refused** — would be re-running an already-applied migration identity; use **0094** instead. |
| `0023` re-apply | **Not required** — body matches reconcile expectations. |

---

## 7. Register reconciliation summary

| Item | Register claim | Hosted probe (31 Dec 2026) |
|------|----------------|----------------------------|
| 0021 applied 10 Dec 2026 | Yes | Yes — **but body ≠ current repo file** |
| 0023 applied 12 Dec 2026 | Yes | Yes |
| 0087–0089 applied 30 Dec 2026 | Yes | Yes (verify OK) |
| 0090–0091 | Apply reports | Yes (verify OK); register rows may lag |
| 0092–0094 | Not in register as applied | **Not applied** |

---

## 8. Recommendations (investigation complete; apply not authorised)

1. **Accept this ledger review** as the read-only baseline for a **separate** hosted DDL approval meeting.
2. **Do not** treat suggested `0094 → 0092 → 0093` order as approval — only as a **dependency-aware draft**.
3. **Before any apply:** named backup + apply ticket listing fingerprints in §3.1 and §5.1.
4. **After apply:** re-run `hosted-migration-ledger-review.mjs`, both multi-business verify scripts, and `pnpm test:multi-business-tranche3` against staging API (when app build supports operating headers).
5. **Update** `BOMI-MIGRATION-REGISTER-001.md` with 0090–0091 rows if missing, and add pending 0092–0094 entries when approved.

---

## 9. Repeatable evidence

```bash
node scripts/database/hosted-migration-ledger-review.mjs | tee evidence/hosted-migration-ledger-review-$(date -u +%Y%m%d).json
```

Store output under `evidence/` for audit trail (gitignored if contains environment metadata — review before commit).
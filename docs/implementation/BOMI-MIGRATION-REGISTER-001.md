# BOMI — Migration register 001

**Updated:** 14 December 2026 (Workstream G design-only note; no migration assigned). Prior: 12 December 2026. **Purpose:** human-readable evidence index for applied/prepared migrations. It is **not** a second source of truth.

**Authoritative checks (executable):**

- `node scripts/database/hosted-impl-018-reconcile.mjs` — 0019/0020/0021/0022 presence, RLS, indexes, function bodies, apply order, idempotency.
- `node scripts/database/hosted-migration-head-check.mjs` — head classification through 0016.
- `pnpm mvp:standard-deploy-preflight` — env + reconcile + hosted suite (writes `evidence/BOMI-MVP-STANDARD-DEPLOY-PREFLIGHT-*.json`).

Do not renumber migrations or edit applied files. New work is additive and verified on a disposable database first.

**Workstream G — Storefront Commerce (registered 14 Dec 2026):** Phase 1 is approved as **design/contract only**. No migration number is assigned, no migration file exists, and no SQL has been executed or applied. A proposed migration design may be prepared only under a separate Phase 1 implementation authorisation; this register must not list it as applied.

## Status

| Migration | File                                                | Status                  | Environment / date                                                       | Evidence                                          | Verification                                                             |
| --------- | --------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------ |
| 0015      | `0015_onboarding_foundation.sql`                    | Applied                 | Hosted project, IMPL-017 package                                         | `BOMI-IMPL-017-HOSTED-EXECUTION-EVIDENCE-001.md`  | Package acceptance C-18; hosted head through 0016                        |
| 015       | `015_onboarding_rls.sql`                            | Applied                 | Hosted, IMPL-017                                                         | same                                              | RLS/FORCE checks in IMPL-017 evidence                                    |
| 0016      | `0016_onboarding_wp02_enforcement.sql`              | Applied                 | Hosted, IMPL-017 WP02                                                    | `BOMI-IMPL-017-WP02-OWNER-ACCEPTANCE-001.md`      | tenant-scope grant + `workflow.submit/approve` checks                    |
| 016       | `016_onboarding_wp02_enforcement_rls.sql`           | Applied                 | Hosted, IMPL-017 WP02                                                    | same                                              | RLS/FORCE; policy checks                                                 |
| 0017      | `0017_construction_c4.sql`                          | Applied                 | Hosted, C4                                                               | `deferred-scope-register.md` (P10-C4 tranche 1)   | postflight/accepted package                                              |
| 017       | `017_construction_c4_rls.sql`                       | Applied                 | Hosted, C4                                                               | same                                              | RLS checks                                                               |
| 0019      | `0019_onboarding_activation.sql`                    | **Applied 10 Dec 2026** | Hosted (pilot `a0190180-…`)                                              | `BOMI-IMPL-018-HOSTED-EXECUTION-EVIDENCE-001.md`  | `mig_0019_outcomes_table`, `mig_0019_rls_enabled`                        |
| 019       | `019_onboarding_activation_rls.sql`                 | **Applied 10 Dec 2026** | Hosted                                                                   | same                                              | 2 policies; RLS + FORCE                                                  |
| 0020      | `0020_tenant_member_provision.sql`                  | **Applied 10 Dec 2026** | Hosted                                                                   | same                                              | `mig_0020_provision_fn`                                                  |
| 0021      | `0021_onboarding_activation_grants.sql`             | **Applied 10 Dec 2026** | Hosted                                                                   | same                                              | `mig_0021_activation_grant_fn`; grant_write references activation helper |
| 0022      | `0022_provision_membership_ambiguous_tenant_id.sql` | **Applied Dec 2026**    | Hosted                                                                   | tracker 6.08/6.29                                 | `mig_0022_provision_fix`                                                 |
| 0023      | `0023_grant_provisioned_by_update_fix.sql`          | **Applied 12 Dec 2026** | Hosted (pre-backup `.local/backups/bomi-staging-pre-0023-20261212.dump`) | `BOMI-M6-ACCESS-INTEGRITY-REMEDIATION-001.md` §5  | `mig_0023_provisioned_by_fix=true`; `next_apply=null`                    |
| 0024      | `0024_forms_foundation.sql`                         | **Applied 12 Dec 2026** | Hosted; backup `bomi-staging-pre-forms-0024-direct-20261212.dump`        | `BOMI-FORMS-CAPABILITY-SPEC-001.md` §13d          | 4 tables, 5 templates, 2 functions, RLS/FORCE, triggers                  |
| 024       | `024_forms_rls.sql`                                 | **Applied 12 Dec 2026** | Hosted; same backup                                                      | same                                              | policies 3/3/2/2; tenant isolation PASS                                  |
| 0025      | `0025_membership_status_control.sql`                | **Applied 13 Dec 2026** | Hosted; backup `bomi-staging-pre-access-closeout-20261213.dump`          | `BOMI-ACCESS-MANAGEMENT-COMPLETION-REPORT-001.md` | function, audit trigger, 2 policies, EXECUTE PASS                        |
| 0026      | `0026_employment_role_template.sql`                 | **Applied 13 Dec 2026** | Hosted; same backup                                                      | same                                              | nullable column PASS; 0/1 existing row assigned                          |
| 0027      | `0027_invitation_resend_audit.sql`                  | **Applied 13 Dec 2026** | Hosted; same backup                                                      | same                                              | resend audit function + EXECUTE PASS                                     |
| 0028      | `0028_forms_scope_sharing_daily_expense.sql`        | **Applied 13 Dec 2026** | Hosted; backup `bomi-staging-pre-forms-scope-daily-0028-20261213.dump`   | `BOMI-FORMS-DAILY-EXPENSE-AND-EVIDENCE-001.md`    | table, 5 functions, 2 triggers, template, policies PASS                  |
| 025       | `025_forms_scope_sharing_rls.sql`                   | **Applied 13 Dec 2026** | Hosted; same backup                                                      | same                                              | 4 policies; RLS + FORCE; creator/reviewer update split PASS              |
| 0029      | `0029_daily_expense_vendors_and_dates.sql`          | **Applied 13 Dec 2026** | Hosted; backup `bomi-staging-pre-expense-vendors-0029-20261213.dump`     | `BOMI-FORMS-DAILY-EXPENSE-AND-EVIDENCE-001.md`    | vendor table, trigger/audit, one/day index, policies PASS                |
| 026       | `026_expense_vendors_rls.sql`                       | **Applied 13 Dec 2026** | Hosted; same backup                                                      | same                                              | 3 policies; RLS + FORCE; vendor read/write PASS                          |

**Daily expense past dates and vendors (13 Dec 2026):** `0029` and `026` were applied to hosted after the backup above. Postflight verified the vendor table, generated name key, trigger and audit, one-form-per-day index, three policies, RLS/FORCE and `bomi_app` privileges. Disposable: past date PASS, duplicate date rejected PASS, another person same date PASS, vendor upsert/reuse PASS. Code `fa9aee4` remains undeployed.

**Forms scope, sharing and daily expense (13 Dec 2026):** `0028` and `025` were applied to hosted after the backup above. Postflight verified the members table, five functions, two triggers, the `daily_expense` template, four policies, RLS/FORCE and `bomi_app` privileges. Active templates moved from 5 to 6; form instances stayed at 3 and shared members at 0. Code `25c0864` remains undeployed. See `BOMI-FORMS-DAILY-EXPENSE-AND-EVIDENCE-001.md`.

**Access and invitation close-out (13 Dec 2026):** `0025`, `0026` and `0027` applied after backup; postflight verify and read-only preflight passed. Disposable: membership 15/15, forms 22/22, internal HTTP 11/11. Code deploy remains pending. See `BOMI-ACCESS-MANAGEMENT-COMPLETION-REPORT-001.md`.

**No `0018` file exists.** The IMPL-018 sequence uses 0019+019, 0020, 0021, then 0022. Do not reuse 0018.

## Re-verification (read-only, 12 Dec 2026)

| Check                                                                                | Result                                  |
| ------------------------------------------------------------------------------------ | --------------------------------------- |
| `onboarding_activation_outcomes` exists                                              | ✅                                      |
| RLS + FORCE RLS; policies                                                            | ✅ (2 policies)                         |
| `bomi.provision_tenant_login_membership`, `bomi.onboarding_activation_grant_allowed` | ✅ present, EXECUTE for `bomi_app`      |
| Pilot outcome row                                                                    | ✅ `1bc7f7d2-…` / business `25aec17c-…` |
| Activation audit rows                                                                | ✅ canonical, grants, module activation |

## Open migration items

- **0023** applied 12 Dec 2026 (pre-backup + reconcile evidence above).
- Hosted recovery is manual `pg_dump` only (Supabase Free; no PITR) — owner decisions **M3-O-09** (tier/PITR) and **M3-O-10** (paired restore drill) remain deferred.

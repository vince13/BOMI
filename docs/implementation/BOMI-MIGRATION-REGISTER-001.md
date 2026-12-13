# BOMI — Migration register 001

**Updated:** 12 December 2026. **Purpose:** human-readable evidence index for applied/prepared migrations. It is **not** a second source of truth.

**Authoritative checks (executable):**

- `node scripts/database/hosted-impl-018-reconcile.mjs` — 0019/0020/0021/0022 presence, RLS, indexes, function bodies, apply order, idempotency.
- `node scripts/database/hosted-migration-head-check.mjs` — head classification through 0016.
- `pnpm mvp:standard-deploy-preflight` — env + reconcile + hosted suite (writes `evidence/BOMI-MVP-STANDARD-DEPLOY-PREFLIGHT-*.json`).

Do not renumber migrations or edit applied files. New work is additive and verified on a disposable database first.

## Status

| Migration | File                                                | Status                     | Environment / date                                                       | Evidence                                         | Verification                                                             |
| --------- | --------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------ |
| 0015      | `0015_onboarding_foundation.sql`                    | Applied                    | Hosted project, IMPL-017 package                                         | `BOMI-IMPL-017-HOSTED-EXECUTION-EVIDENCE-001.md` | Package acceptance C-18; hosted head through 0016                        |
| 015       | `015_onboarding_rls.sql`                            | Applied                    | Hosted, IMPL-017                                                         | same                                             | RLS/FORCE checks in IMPL-017 evidence                                    |
| 0016      | `0016_onboarding_wp02_enforcement.sql`              | Applied                    | Hosted, IMPL-017 WP02                                                    | `BOMI-IMPL-017-WP02-OWNER-ACCEPTANCE-001.md`     | tenant-scope grant + `workflow.submit/approve` checks                    |
| 016       | `016_onboarding_wp02_enforcement_rls.sql`           | Applied                    | Hosted, IMPL-017 WP02                                                    | same                                             | RLS/FORCE; policy checks                                                 |
| 0017      | `0017_construction_c4.sql`                          | Applied                    | Hosted, C4                                                               | `deferred-scope-register.md` (P10-C4 tranche 1)  | postflight/accepted package                                              |
| 017       | `017_construction_c4_rls.sql`                       | Applied                    | Hosted, C4                                                               | same                                             | RLS checks                                                               |
| 0019      | `0019_onboarding_activation.sql`                    | **Applied 10 Dec 2026**    | Hosted (pilot `a0190180-…`)                                              | `BOMI-IMPL-018-HOSTED-EXECUTION-EVIDENCE-001.md` | `mig_0019_outcomes_table`, `mig_0019_rls_enabled`                        |
| 019       | `019_onboarding_activation_rls.sql`                 | **Applied 10 Dec 2026**    | Hosted                                                                   | same                                             | 2 policies; RLS + FORCE                                                  |
| 0020      | `0020_tenant_member_provision.sql`                  | **Applied 10 Dec 2026**    | Hosted                                                                   | same                                             | `mig_0020_provision_fn`                                                  |
| 0021      | `0021_onboarding_activation_grants.sql`             | **Applied 10 Dec 2026**    | Hosted                                                                   | same                                             | `mig_0021_activation_grant_fn`; grant_write references activation helper |
| 0022      | `0022_provision_membership_ambiguous_tenant_id.sql` | **Applied Dec 2026**       | Hosted                                                                   | tracker 6.08/6.29                                | `mig_0022_provision_fix`                                                 |
| 0023      | `0023_grant_provisioned_by_update_fix.sql`          | **Applied 12 Dec 2026**    | Hosted (pre-backup `.local/backups/bomi-staging-pre-0023-20261212.dump`) | `BOMI-M6-ACCESS-INTEGRITY-REMEDIATION-001.md` §5 | `mig_0023_provisioned_by_fix=true`; `next_apply=null`                    |
| 0025      | `0025_membership_status_control.sql`                | **Prepared — NOT applied** | Local disposable only                                                    | `BOMI-ACCESS-INVITATION-ASSESSMENT-001.md` §15   | 15/15 membership + resend audit + RLS PASS; postflight verify PASS       |
| 0026      | `0026_employment_role_template.sql`                 | **Prepared — NOT applied** | Local disposable only                                                    | same                                             | nullable column compatibility PASS                                       |
| 0024      | `0024_forms_foundation.sql`                         | **Prepared — NOT applied** | Local disposable only                                                    | `BOMI-FORMS-CAPABILITY-SPEC-001.md` §13a–13b     | 18/18 disposable; 8 unit tests PASS                                      |
| 024       | `024_forms_rls.sql`                                 | **Prepared — NOT applied** | Local disposable only                                                    | same                                             | RLS/FORCE, scope + tenant isolation PASS                                 |

**Access and invitation close-out (13 Dec 2026):** `0025_membership_status_control.sql` (SECURITY DEFINER membership status function, audit trigger, tenant-admin read policies) and `0026_employment_role_template.sql` (nullable role-template metadata) and `0027_invitation_resend_audit.sql` (resend audit) are **prepared, not applied** to hosted. Disposable verification: `scripts/database/membership-status-disposable-test.mjs` 15/15; forms foundation 22/22; internal HTTP 11/11.

**Access and invitation slice (13 Dec 2026):** no migration. The capability reuses workforce, assignment, membership, grant and audit tables. See `BOMI-ACCESS-INVITATION-ASSESSMENT-001.md` §9.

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

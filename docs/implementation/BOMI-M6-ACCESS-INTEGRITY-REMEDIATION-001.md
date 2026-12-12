# BOMI — M6 access integrity remediation 001

**Date:** 12 December 2026. **Tenant:** D Sams `b98b020f-3696-4309-bf8d-30870d0890fa`; **Business:** `4f7342ef-3379-48dc-94df-ec7c6329c752`.

**Scope:** F1 (grant backfill integrity) and F2 (membership provisioning) from the 11 December analysis. No RLS, permission-model, authentication or tenant-isolation change. No replication-role suppression used for the remediation. R9 and RES-1–8 remain as recorded; `authority_limits.enforcement` unchanged.

## 1. F1 — inventory before remediation

Read-only inventory across all grant tables (DB admin, RLS bypass only for counting):

| Measure                                      | Value  |
| -------------------------------------------- | ------ |
| Active grants                                | 101    |
| Active grants with **no audit row**          | **34** |
| Active grants held by a **non-member** actor | **20** |
| Duplicate active grants                      | 0      |

The 34 unaudited grants came from three paths: tenant bootstrap (09:46:19), an admin SQL template apply (11:37), and `hosted-m6-pilot-grant-delta.mjs` (17:30/17:31) which sets `session_replication_role = replica`.

The non-member actor is `00000000-0000-4000-8000-000000000001` (a placeholder `user_accounts` row with no `tenant_memberships`). It held 4 finance, 4 inventory, 4 procurement, 7 F&B and 1 access grant — all unusable and unjustified.

## 2. Method (no weakening)

- **Writes** ran as `bomi_app` with a genuine tenant administrator actor (`bomi.tenant_id` + `bomi.user_account_id`), so RLS, `enforce_grant_administration`, and `record_organisation_change` audit triggers all remained active.
- **Counting/verification** ran on the admin connection (RLS bypass) so audit/membership checks are not filtered.
- No `session_replication_role` was used.
- Valid self-owned grants were revoked and re-created under a different administrator (no self-grant, new audit rows). Permissions were not widened; no new codes.
- Non-member grants were revoked.
- One bootstrap-created access grant (`provisioned_by = 'postgres'`) could not be updated by `bomi_app` because `enforce_grant_administration` nulls `provisioned_by` on UPDATE and then rejects the row as "widened". It was revoked through the **sanctioned bootstrap path** (`bomi.grant_bootstrap = 'designated'`, `access_permission_grants` only) with the admin actor set, producing an audit row. Migration `0023_grant_provisioned_by_update_fix.sql` is prepared to remove this class of defect; **not applied to hosted**.

## 3. F1 — result

| Measure                           | Before | After  |
| --------------------------------- | ------ | ------ |
| Active grants                     | 101    | **80** |
| Unaudited active grants           | 34     | **0**  |
| Grants held by non-members        | 20     | **0**  |
| Self-owned active grants          | 34     | **0**  |
| Duplicate active grants           | 0      | **0**  |
| Recent grant audit rows (last 2h) | —      | **87** |

Effective permissions were unchanged for the two administrators and reduced by one for the operator:

| Actor       | Role                                    | Before                           | After                                                                       |
| ----------- | --------------------------------------- | -------------------------------- | --------------------------------------------------------------------------- |
| `e48e002e…` | owner/admin (`okposidigital@gmail.com`) | 31 business codes + tenant admin | **31 business codes + tenant admin** (unchanged)                            |
| `652180de…` | second administrator                    | 31 business codes + tenant admin | **31 business codes + tenant admin** (unchanged)                            |
| `62caf84d…` | operator / independent reviewer         | tenant admin + 8 M6 codes        | **8 M6 codes + `workflow.approve`** (tenant `access.manage_grants` revoked) |

**Owner decision:** the operator lost tenant-wide grant administration as least privilege (an operator does not need to manage grants). If the owner intends this account to remain an administrator, re-grant via **Access & permissions** in the PWA — this will be audited.

Placeholder `00000000-…-0001` retains an active `user_accounts` row but has no membership and no grants; it cannot act.

## 4. F2 — membership provisioning

`scripts/hosted/provision-dsams-customer-membership.mjs` no longer inserts memberships as superuser. It now:

1. resolves the Supabase user by exact email (with paginated fallback);
2. calls `bomi.provision_tenant_login_membership($1)` as `bomi_app` with a genuine tenant administrator actor;
3. applies pilot role templates through `POST /organisation/role-templates/:id/apply` (audited, idempotent);
4. refuses assurance/pilot tenant IDs and refuses a target equal to the administering admin (self-grant).

Disposable verification (`scripts/database/membership-provision-disposable-test.mjs`, fresh cluster, dropped):

| Case                                                   | Result   |
| ------------------------------------------------------ | -------- |
| Admin provisions a Supabase login into the tenant      | **PASS** |
| Exactly one membership (duplicate protection)          | **PASS** |
| Re-provision idempotent (same account, one membership) | **PASS** |
| Ordinary member without authority rejected             | **PASS** |
| Cross-tenant provisioning rejected                     | **PASS** |

## 5. Migration 0023 (prepared, not applied)

`database/migrations/0023_grant_provisioned_by_update_fix.sql` changes `enforce_grant_administration` so `provisioned_by` is nulled only on INSERT. Disposable proof (`scripts/database/grant-update-fix-disposable-test.mjs`):

| Case                                                     | Result                   |
| -------------------------------------------------------- | ------------------------ |
| Bootstrap grant has `provisioned_by`                     | PASS                     |
| Pre-0023 authorised revoke blocked ("cannot be widened") | PASS (defect reproduced) |
| Post-0023 revoke succeeds under `bomi_app`               | PASS                     |
| Grant revoked                                            | PASS                     |
| Revoke audited to the admin actor                        | PASS                     |

**Applied to hosted 12 Dec 2026** after `pg_dump` pre-backup `.local/backups/bomi-staging-pre-0023-20261212.dump`; `pnpm db:apply-grant-update-0023` → `grant_update_0023_ok`; reconcile `mig_0023_provisioned_by_fix=true`.

## 6. Boundaries and residuals

- No shared/hosted schema change in this remediation (only data repair + local migration file).
- No permission widening; one authority reduction (operator tenant admin).
- R9 accepted residual; RES-1–8 not started; `authority_limits` not enforced.
- The hosted release preflight is blocked only by the undeployed web/API tranche (see release report).

## 7. Post-release verification corrections (12 Dec)

While running the full local regression set after deploy, three pre-existing harness drifts and one API mapping defect surfaced and were corrected:

1. **API refusal mapping** (`api-exception.filter.ts`): `AuthorisedSessionError` wrapped every non-ApiException database error as 503. Constraint refusals (`23503`, `23514`, `23502`, `22P02`) now return 400 and `23505`/`40001` return 409; `42501` remains 403. This restores the documented "database refusals without leaking detail" behaviour and keeps invite/session errors non-opaque.
2. **Tenant-isolation allowlist**: added `bomi.authorised_tenant_labels` (SECURITY DEFINER, added 8 Dec) to the expected function set.
3. **Session lifecycle**: a disabled account now correctly returns `account_not_provisioned` (not `unauthenticated`); the assertion accepts either while still requiring refusal.
4. **Business-Control fixture**: granted `procurement.read` so the exception source node is visible to the recorder, matching production role templates.

After these: Jest **129 passed / 28 skipped**, `run-isolation` and `run-core-api-isolation` both green.

# Proposed migration register amendments — 0090–0094 (MB-WP05)

**Status:** **Pending owner apply** — do not mark as applied until hosted execution + verify.  
**Parent register:** `BOMI-MIGRATION-REGISTER-001.md`  
**Ledger review:** `BOMI-MULTI-BUSINESS-HOSTED-MIGRATION-LEDGER-REVIEW-001.md`

---

## Classification key

| Class | Meaning |
|-------|---------|
| **H** | Historically applied on hosted (unchanged) |
| **R** | Repository file edited after historical apply (forward correction required) |
| **F** | Forward corrective migration (not yet on hosted) |
| **P** | Pending new migration apply |

---

## Rows to add or update

| Migration | File | Register status (proposed) | Class | Hosted verify (31 Dec 2026) | Evidence after apply |
|-----------|------|----------------------------|-------|---------------------------|----------------------|
| 0090 | `0090_procurement_supplier_register_supply_write.sql` | **Applied 30 Dec 2026** (staging) | H | `forms_0090_verify_ok` | Apply report JSON |
| 0091 | `0091_procurement_supplier_update_rls.sql` | **Applied 30 Dec 2026** (staging) | H | `forms_0091_verify_ok` | Apply report JSON |
| 0021 | `0021_onboarding_activation_grants.sql` | Applied 10 Dec 2026 — **body diverges from repo** | H + **R** | reconcile `mig_0021_activation_grant_fn` true; fingerprint `d67b1e30…` | Do **not** re-apply file |
| 0023 | `0023_grant_provisioned_by_update_fix.sql` | Applied 12 Dec 2026 — INSERT guard OK; trigger lacks repo starter block | H + **R** | `mig_0023_provisioned_by_fix` true | Do **not** re-apply file |
| 0094 | `0094_model_a_activation_grant_reconciliation.sql` | **Pending** | F | `multi_business_0094_verify_fail` | `db:verify-multi-business-0094` → ok |
| 0092 | `0092_multi_business_operating_context.sql` | **Pending** | P | `multi_business_0092_verify_fail` | `db:verify-multi-business-0092` → ok |
| 0093 | `0093_multi_business_scope_and_provisioning.sql` | **Pending** | P | `multi_business_0093_verify_fail` | `db:verify-multi-business-0093` → ok |

---

## Post-application fingerprint expectations

After successful apply on staging, `hosted-migration-ledger-review.mjs` should report approximately:

| Field | Expected |
|-------|----------|
| `permissions_initiate_and_group` | `2` |
| `business_activation_requests` | `true` |
| `authorised_operating_contexts` | `true` |
| `scope_within_operating_business` | `true` |
| `model_a_starter_self_grant_allowed` | `true` |
| `onboarding_activation_grant_allowed.initiate_path` | `true` |
| `grant_write_allowed.model_a_starter` | `true` (via `model_a_starter_self_grant_allowed` in body) |

**Capture actual MD5** from first staging apply and attach to release ticket (disposable bundle run can pre-compute reference hashes if needed).

---

## Verification-only evidence (this mandate)

| Script | Hosted pre-apply |
|--------|------------------|
| `hosted-impl-018-reconcile.mjs` | ok |
| `db:verify-forms-0087`–`0091` | ok |
| `db:verify-multi-business-0092/0093/0094` | **fail** (expected) |
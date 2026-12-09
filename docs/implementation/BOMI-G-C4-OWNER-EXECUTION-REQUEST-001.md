# BOMI — G-C4 owner execution request (finance + procurement operational grants)

**Date:** 9 December 2026.  
**Status:** **AWAITING OWNER APPROVAL** — agents must not run against hosted Supabase.

## What to execute

1. Confirm **0017** org bootstrap (`…aaab` business exists): `scripts/database/proposed/0017_hosted_evidence_grants_assurance.sql` §1b–2 (if not already applied).
2. From repo root with pooler/admin credentials:

```bash
export DATABASE_ADMIN_URL='…'   # or BOMI_LOGIN_POOLER_PASSWORD + SUPABASE_POOLER_* per evidence runbook
node scripts/database/hosted-operational-grants-finance-procurement.mjs
```

Reference SQL: `scripts/database/proposed/0018_hosted_operational_grants_finance_procurement.sql`.

## Expected permissions (business `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`, actor admin `55555555-5555-4555-8555-555555555555`)

| Domain | Codes |
| ------ | ----- |
| Finance | `finance.read`, `finance.manage_accounts`, `finance.post`, `finance.record_invoice` |
| Procurement | `procurement.read`, `procurement.manage_suppliers`, `procurement.request`, `procurement.order`, `procurement.receive` |
| Inventory (receipt path) | `inventory.read`, `inventory.manage`, `inventory.move` |

**Excluded:** `inventory.adjust` (not required for goods receipt), F&B codes, superadmin bootstrap beyond existing 0017.

## Verification

**SQL post-flight** (read-only) — see §4 in `0018` proposal; expect 11 active grant rows.

**API post-flight** (admin JWT, `X-Tenant-Id: aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`):

```http
GET /api/v1/operational/effective-permissions
```

Must include all codes above (12 total) with `scope_type=business`, `scope_id=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`.

```http
POST /api/v1/business-control/finance/ledger-accounts
POST /api/v1/business-control/procurement/suppliers
```

Expect **201** (not **403**).

## Rollback

Set `status = 'revoked'` on the affected `*_permission_grants` rows for admin at business `…aaab` (examples in `0018` §6). Re-run the Node script to restore idempotently.

## Script success JSON

```json
{
  "event": "hosted_operational_grants_ok",
  "businessGrantAdminAppointed": false,
  "financeRowsInserted": 4,
  "procurementRowsInserted": 4,
  "inventoryRowsInserted": 3
}
```

`RowsInserted` may be **0** on rerun (idempotent).
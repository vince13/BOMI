# BOMI — G-C4 owner execution request (finance + procurement operational grants)

**Date:** 9 December 2026.  
**Status:** **OWNER MAY EXECUTE** — agents must not run grant SQL against hosted Supabase without explicit approval. Post-flight **must** prove all **12** effective permissions at business `…aaab`; successful INSERT / script start is **not** sufficient.

## What to execute

1. Confirm **0017** org bootstrap (`…aaab` business exists): `scripts/database/proposed/0017_hosted_evidence_grants_assurance.sql` §1b–2 (if not already applied).
2. From repo root with pooler/admin credentials **and** live API check:

```bash
export DATABASE_ADMIN_URL='…'   # or BOMI_LOGIN_POOLER_PASSWORD + SUPABASE_POOLER_* per evidence runbook
export BOMI_API_URL='https://…'   # hosted Nest API
export HOSTED_ASSURANCE_ADMIN_JWT='…'   # admin JWT; sub 66666666-6666-4666-8666-666666666666
node scripts/database/hosted-operational-grants-finance-procurement.mjs
```

Reference SQL: `scripts/database/proposed/0018_hosted_operational_grants_finance_procurement.sql`.

**API-only re-check** (after grants, or if grants were applied earlier):

```bash
export BOMI_API_URL='…'
export HOSTED_ASSURANCE_ADMIN_JWT='…'
node scripts/database/verify-g-c4-effective-permissions.mjs
# optional SQL cross-check:
node scripts/database/verify-g-c4-effective-permissions.mjs --sql
```

## Expected permissions (business `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`, actor admin `55555555-5555-4555-8555-555555555555`)

| Domain | Codes |
| ------ | ----- |
| Finance | `finance.read`, `finance.manage_accounts`, `finance.post`, `finance.record_invoice` |
| Procurement | `procurement.read`, `procurement.manage_suppliers`, `procurement.request`, `procurement.order`, `procurement.receive` |
| Inventory (receipt path) | `inventory.read`, `inventory.manage`, `inventory.move` |

**Total: 12 codes** at `scope_type=business`, `scope_id=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`.

**Excluded:** `inventory.adjust` (not required for goods receipt), F&B codes, superadmin bootstrap beyond existing 0017.

Canonical list: `G_C4_EXPECTED_PERMISSION_CODES` in `scripts/database/g-c4-postflight.mjs`.

## Verification (mandatory for G-C4 sign-off)

### 1. SQL grant rows (necessary, not sufficient)

Read-only query in `0018` §4 / `G_C4_SQL_GRANT_CODES_QUERY`: expect **exactly 12** active codes for admin at business `…aaab` (no missing, no unexpected codes in that domain grant union).

### 2. API effective-permissions (authorisation proof)

Admin JWT + `X-Tenant-Id: aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`:

```http
GET /api/v1/operational/effective-permissions
```

Filter response rows where `scope_type=business` and `scope_id=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`. The **sorted `code` list must equal** the 12 expected codes above. Other permissions at other scopes (e.g. evidence) do not satisfy G-C4.

```http
POST /api/v1/business-control/finance/ledger-accounts
POST /api/v1/business-control/procurement/suppliers
```

Expect **201** (not **403**) — smoke only after §2 passes.

The hosted Node script **exits 0** only when both SQL grant codes **and** API post-flight report `ok: true` with `foundCount: 12` and `missing: []`.

### Success JSON (full G-C4)

```json
{
  "event": "hosted_operational_grants_ok",
  "expectedPermissionCount": 12,
  "postflight": {
    "sql": { "ok": true, "foundCount": 12, "missing": [], "extra": [], "found": ["…12 codes…"] },
    "api": {
      "ok": true,
      "foundCount": 12,
      "missing": [],
      "found": ["…12 codes…"],
      "endpoint": "GET /api/v1/operational/effective-permissions"
    }
  },
  "authorizationProof": "All 12 expected permission codes present at business scope in effective-permissions API response."
}
```

`RowsInserted` may be **0** on rerun (idempotent). **Do not** treat `hosted_operational_grants_ok` from an older script version or INSERT-only output as G-C4 complete.

### Failure JSON (incomplete)

```json
{
  "event": "hosted_operational_grants_incomplete",
  "reason": "effective_permissions_incomplete",
  "postflight": {
    "sql": { "ok": true, "foundCount": 12, "missing": [] },
    "api": { "ok": false, "foundCount": 11, "missing": ["procurement.read"], "found": ["…"] }
  }
}
```

Exit code **1** — remediate grants / JWT / tenant header, then re-run verify script.

## Rollback

Set `status = 'revoked'` on the affected `*_permission_grants` rows for admin at business `…aaab` (examples in `0018` §6). Re-run the Node script to restore idempotently. Re-run `verify-g-c4-effective-permissions.mjs` and confirm API `missing` lists all 12 until rollback is reflected.
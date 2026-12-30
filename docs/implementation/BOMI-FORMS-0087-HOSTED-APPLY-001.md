# Hosted apply — migration 0087 (expense vendor promotion link)

## What 0087 does

Adds nullable link columns on `expense_vendors`, composite FK to `procurement_suppliers`, scope CHECK, partial unique index, and `bomi.guard_expense_vendor_promotion_link` trigger. **No `UPDATE` or `DELETE` on existing Forms or Procurement rows** — existing vendors and suppliers are unchanged (new columns default to `NULL`).

## Operator workflow (verify-first)

1. Set `DATABASE_ADMIN_URL` (admin role) and optionally `SUPABASE_PROJECT_REF` for host identity check.
2. **Read-only preflight (required):**
   ```bash
   pnpm db:verify-forms-0087
   ```
   Exit `0` → `forms_0087_verify_ok` with full JSON `report` (prerequisites, schema, post-integrity).
3. **Apply (owner-approved only):**
   ```bash
   HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-forms-0087
   ```
   Refuses without `HOSTED_EXECUTION_APPROVED=1`. Idempotent when schema already complete (`forms_0087_already_applied`).

## Script behaviour

**Path:** `scripts/database/apply-forms-0087-expense-vendor-promotion.mjs`

| Check | Purpose |
| --- | --- |
| Project ref | Compare URL `db.<ref>.supabase` to `SUPABASE_PROJECT_REF` when set |
| Prerequisites | `expense_vendors`, `procurement_suppliers` exist |
| Partial state | Any of columns/FK/CHECK/index/trigger present but incomplete → **refuse** (`forms_0087_partial_state_refused`) |
| Schema | All three columns, FK, CHECK, unique index, guard function + trigger |
| Post-integrity | No scope-pair violations; no orphan `linked_procurement_supplier_id` |

Verify-only mode needs **only** `DATABASE_ADMIN_URL` (no apply approval).

## Rollback and limitations

**Do not** “roll back” by `DROP COLUMN` after promotions have run:

- Promoted vendors reference real `procurement_suppliers` rows used on POs and operational paths.
- Dropping columns destroys audit trail and can leave application code and DB rules out of sync.
- `ON DELETE RESTRICT` on the FK blocks deleting suppliers that are still linked from vendors.

**Safe forward-only remediation:** new migration that adjusts behaviour with explicit data migration and owner sign-off.

**Reversing a mistaken promotion** is an application/data operation (not migration rollback): archive supplier/vendor independently; link columns remain set unless a controlled unlink feature is added later.

## Application dependency

Server promotion path requires 0087 objects. Until hosted apply succeeds, promotion API will fail on databases without link columns/trigger.

## Related evidence

- Disposable: `forms-disposable-schema.mjs` includes 0087; `pnpm test:forms-slice4-verification` passed locally.
- Register: `BOMI-MIGRATION-REGISTER-001.md` row 0087.
# Forms vendor promotion — final security review and 0087 readiness

**Local acceptance:** `pnpm test:forms-slice4-verification` → `slice4_verification_ok` (2026-12-30T11:32:14Z). Suite not re-run for this document.

## 1. Promotion link protection — test evidence

**Spec file:** `apps/server/test/forms-vendor-procurement-promotion-http-database.spec.ts`  
**Last gate:** 10/10 pass on disposable PostgreSQL (`vendorProcurementPromotionHttp.exitCode: 0`).

| Test name | What it proves |
| --- | --- |
| **rejects vendor API body fields that attempt to set promotion link** | `POST /api/v1/forms/vendors` with `linkedProcurementSupplierId` → **400**; `.strict()` DTO rejects forge/overtwrite via create body |
| **preserves promotion link when vendor is saved again through the directory API** | After promotion, `POST /api/v1/forms/vendors` (name/address/phone update) returns same `linkedProcurementSupplierId` / `promotedProcurementScopeId` — upsert does not clear or replace link |
| **blocks application-session SQL from forging or clearing promotion link** | `DATABASE_URL_APP` session `UPDATE` setting or clearing `linked_procurement_supplier_id` / scope columns → **SQLSTATE 42501**; legitimate link unchanged after aborted forges |

**Application layer (not separate tests):** `expenseVendorCreateSchema` `.strict()` in `packages/validation/src/forms.ts`; `saveExpenseVendor` INSERT/ON CONFLICT updates only name/address/phone/banking (`apps/server/src/modules/forms/application/forms.ts`).

**Database layer:** `bomi.guard_expense_vendor_promotion_link` + trigger in `0087_expense_vendor_procurement_promotion.sql`.

## 2. Concurrent promotion

**Test:** `handles concurrent promotion with one supplier and consistent responses` (same spec).

Uses `Promise.all` on two simultaneous `POST …/promote-procurement-supplier` against real Nest HTTP + PostgreSQL:

- Both **200**; same `procurementSupplierId`
- Exactly one `alreadyLinked: false`, one `alreadyLinked: true`
- `COUNT(*)` suppliers with vendor name at tenant = **1**
- Vendor row count with correct `linked_procurement_supplier_id` = **1**
- Third retry → `alreadyLinked: true`, same supplier id

**No additional test required** — implemented and passing in gate.

## 3. Migration 0087 review

**File:** `database/migrations/0087_expense_vendor_procurement_promotion.sql`

| Topic | Finding |
| --- | --- |
| Tenant isolation | Composite FK `(tenant_id, linked_procurement_supplier_id)` → `procurement_suppliers(tenant_id, id)` prevents cross-tenant links |
| FK integrity | `ON DELETE RESTRICT` — cannot delete supplier while vendor links |
| Uniqueness | Partial unique index `(tenant_id, linked_procurement_supplier_id) WHERE NOT NULL` — one vendor per linked supplier per tenant |
| Scope constraints | CHECK enforces all-null or all-set with allowed `promoted_procurement_scope_type` enum |
| Existing records | `ADD COLUMN … NULL` only — no data backfill or destructive DDL |
| Historical data | No changes to `form_instances`, `procurement_suppliers` rows, or PO tables |
| Write path | Trigger requires GUC `bomi.expense_vendor_promotion_link = open` for link column mutations |

## 4. Hosted migration tooling

- **Script:** `scripts/database/apply-forms-0087-expense-vendor-promotion.mjs`
- **Verify-only:** `pnpm db:verify-forms-0087` (`FORMS_0087_VERIFY_ONLY=1`)
- **Apply:** `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-forms-0087`
- **Operator guide:** `BOMI-FORMS-0087-HOSTED-APPLY-001.md`

Verify-first behaviour: project identity, prerequisites (`expense_vendors`, `procurement_suppliers`), full vs **partial** schema detection (refuse partial), post-integrity (scope-pair and orphan FK counts), JSON `report` with rollback limitations.

## 5. Outstanding risks

| Risk | Mitigation |
| --- | --- |
| Hosted 0087 not yet applied | Promotion API fails on DBs without columns/trigger; apply after owner approval + verify |
| No SQL “unlink” for operators | By design; promotion is durable one-way |
| `pnpm test:forms-scope-daily` fail | Pre-existing lock/serial issue; out of 0087 scope |
| Local changes uncommitted / unpushed | Owner commit and deploy decision separate |

## 6. Conclusion

Feature is **locally accepted**. Migration **0087 is ready** for a separate owner-authorised hosted apply decision. **Hosted apply not executed** in this work.
# BOMI Forms vendor → Procurement supplier promotion (001)

## Why two registers stay separate

- **Forms (`expense_vendors`)** — tenant-wide reusable vendors for Daily Expense capture. Any active member can save vendors for expense lines.
- **Procurement (`procurement_suppliers`)** — organisation-node scoped suppliers for purchase orders and operational procurement.

A one-off shop on an expense is not automatically a formal supplier. Promotion is explicit and one-way.

## One-way rule

| Direction | Allowed |
| --- | --- |
| Forms expense vendor → Procurement supplier | Yes, via **Register as a Procurement supplier** (confirmed action) |
| Procurement supplier → Forms expense vendor | **No** — no automatic create, update, or name matching |

## Promotion flow

1. User saves or selects an **active** expense vendor on a private Daily Expense form (not on public share links without persistence).
2. If the user has `procurement.manage_suppliers` for at least one node, they can open **Register as a Procurement supplier**.
3. They choose **Procurement scope** (business, location, etc.) within their grants and confirm.
4. Server creates a **new** `procurement_suppliers` row, sets `expense_vendors.linked_procurement_supplier_id` plus scope columns, and leaves the vendor row intact. **Name, address, phone, account number, and bank** are copied from the expense vendor when present; **email is not copied** (optional on procurement suppliers only).
5. The supplier appears in Procurement supplier pickers for that scope. Contact fields can be edited on **Procurement → Suppliers** without affecting the expense vendor register.

## API

- `POST /api/v1/forms/vendors/:vendorId/promote-procurement-supplier`
- Body: `{ scopeType, scopeId, confirm: true }` (`expenseVendorPromoteProcurementSchema`)
- Permission: `procurement.manage_suppliers` on the chosen scope
- Idempotent when already linked (returns `alreadyLinked: true`, same supplier id)
- Name collision at scope: `409 procurement_supplier_name_conflict` (does not attach to an existing supplier)

## Schema

Migration `0088_procurement_supplier_contact_details.sql` adds optional `address`, `phone`, `email`, `account_number`, and `bank` on `procurement_suppliers` (apply before deploying API that inserts those columns).

Migration `0087_expense_vendor_procurement_promotion.sql`:

- `linked_procurement_supplier_id` FK `(tenant_id, id)` → `procurement_suppliers`, `ON DELETE RESTRICT`
- Scope pair columns with CHECK
- Unique index: one expense vendor link per procurement supplier per tenant
- Trigger `expense_vendors_guard_promotion_link`: link columns writable only when `bomi.expense_vendor_promotion_link = open` (set in promotion transaction only)

## Promotion link security (ownership)

| Layer | Behaviour |
| --- | --- |
| **DTO / validation** | `expenseVendorCreateSchema` is `.strict()` — unknown keys (e.g. `linkedProcurementSupplierId`) rejected with 400. |
| **Service** | `saveExpenseVendor` upsert updates name/address/phone/banking only; never sets or clears link columns. |
| **Promotion only** | `promoteExpenseVendorToProcurementSupplier` sets GUC + link columns inside one transaction. |
| **Database** | `bomi.guard_expense_vendor_promotion_link` blocks INSERT/UPDATE of link columns without GUC; ordinary `bomi_app` session UPDATE cannot forge or clear links (42501). |
| **RLS** | Unchanged tenant-member vendor policies; column guard supplements RLS for promotion fields. |

## Editing and archives

- Vendor and supplier remain independently editable; no silent bi-directional sync.
- Archiving either side does not rewrite historical expenses or POs; UI shows **Registered supplier** when linked.

## Duplicate / retry safety

- Row `FOR UPDATE` on vendor; link update guarded with `linked_procurement_supplier_id IS NULL`.
- Repeat calls return the existing link.
- Failed supplier insert rolls back; vendor stays unchanged.

### Concurrent promotion (verified disposable HTTP)

Two simultaneous `POST …/promote-procurement-supplier` calls for the same vendor:

- Exactly **one** `alreadyLinked: false`, one `alreadyLinked: true`.
- Same `procurementSupplierId` on both 200 responses.
- Count of suppliers with the vendor name at scope = **1**; no orphan suppliers.
- Third call returns `alreadyLinked: true`.

## UX

- `VendorControl` compact/table rows: helper copy *Choose a saved vendor or enter a new vendor name below* and visible **Vendor name** label where the table header omits it.
- Public Daily Expense share: no vendor directory persistence, no promotion UI.

## Tests and evidence

| Command | Purpose |
| --- | --- |
| `apps/server/test/forms-vendor-procurement-promotion-http-database.spec.ts` | 10 HTTP+DB scenarios (promotion, forgery, concurrent, one-way boundary) |
| `pnpm test:forms-slice4-verification` | Slice 4 posting + promotion HTTP + disposable SQL + Playwright (slice 4 + vendor promotion) |
| `pnpm db:verify-forms-0087` | Read-only hosted/disposable post-check for 0087 |
| `pnpm db:apply-forms-0087` | Apply 0087 when `HOSTED_EXECUTION_APPROVED=1` |

Evidence JSON: `BOMI-FORMS-VENDOR-PROMOTION-VERIFICATION-RESULTS.json`  
Screenshots: `docs/implementation/frontend-screenshots/forms-vendor-promotion/` (desktop, tablet, mobile).

## Limitations

- Procurement supplier model remains name-only; vendor address/phone are not copied (supplier schema has no matching fields).
- No dedicated “open linked vendor from Procurement” flow (supplier-only creation path unchanged).

## Hosted apply

**Not applied** on staging/production by this change set.

Script: `scripts/database/apply-forms-0087-expense-vendor-promotion.mjs` (`pnpm db:apply-forms-0087` / `pnpm db:verify-forms-0087`).

- Refuses without `DATABASE_ADMIN_URL`; apply requires `HOSTED_EXECUTION_APPROVED=1`.
- Verify-only mode without apply approval.
- Detects full vs partial 0087 schema; refuses partial states.
- Post-check: columns, FK, CHECK, unique index, guard function + trigger.

## Release-readiness status (2026-12-30)

| Item | Status |
| --- | --- |
| `pnpm test:forms-slice4-verification` | **Pass** — `slice4_verification_ok` (2026-12-30T11:32:14Z) |
| Promotion HTTP integration (10 tests) | **Pass** (included in gate) |
| Playwright vendor promotion | **9/9** + 18 screenshots |
| 0087 verify script | **Ready** — `pnpm db:verify-forms-0087`; see `BOMI-FORMS-0087-HOSTED-APPLY-001.md` |
| `pnpm test:forms-scope-daily` | **Fail** on legacy draft serial (pre-existing; not 0087) |
| Hosted 0087 apply | **Pending owner approval** |
| Git push / deploy | **Not done** |
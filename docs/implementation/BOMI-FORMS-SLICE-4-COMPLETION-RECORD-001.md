# BOMI Forms Slice 4 — completion tranche record (local)

**Base commit:** `bf23591` (canonical posting foundation)  
**Migrations (local only, not hosted):** `0085_forms_canonical_posting_procurement_po.sql`, `0086_forms_posting_in_progress.sql`

## Delivered

### WP1 — Entity resolution UX

- `PurchaseOrderFields` — supplier picker, per-line inventory item picker, multi-line entry, totals; stores `supplierId`, `itemId`, display names for read views.
- `GoodsReceivedNoteFields` — `purchaseOrderId` and `locationId` pickers; preserves delivery metadata; does not infer PO from free-text `poNumber`.
- `FormEntitySelect` — controlled remote entity search wired to operational reads.
- Submit readiness enforces IDs for PO/GRN (`form-submit-readiness.ts`).

**Backward compatibility:** Legacy drafts with text `supplier` / lines without `itemId` remain editable; submit is blocked until entities are selected. Posting continues to require IDs (unchanged).

### WP2 — Procurement presentation

- GET `/api/v1/operational/procurement/purchase-order-documents`
- GET `/api/v1/operational/procurement/purchase-order-document-lines`
- `/procurement` panels for multi-line documents and lines; distinguishes **Approved form** vs **Direct procurement** via `source_form_instance_id`.
- Form detail `document-links` API returns human `display_label` for linked PO lines.

### WP3 — Posting integrity

- `SAVEPOINT canonical_posting` around dispatch — failed posting rolls back operational writes within the request transaction.
- `SELECT … FOR UPDATE` on form row at post start.
- `posting_in_progress` status (`0086`) visible during posting.
- Idempotency: `ON CONFLICT DO NOTHING` on concurrent `form_posting_attempts` insert.
- Disposable DB script: `pnpm test:forms-canonical-posting` (requires local Docker; failed to connect in this verification environment — re-run on a host with working `postgres:16-alpine` pull/bind)

### WP4 — Verification

- Unit: `tests/web/form-submit-readiness.spec.ts` (PO ID rules).
- Playwright (mobile viewport): `apps/web/tests/forms-slice4-procurement-po.spec.ts`.
- OpenAPI: purchase-order document routes registered.

## Data mapping (PO form → canonical)

| Form field | Posted target |
|------------|----------------|
| `supplierId` | `procurement_purchase_orders.supplier_id` |
| `items[].itemId` | `procurement_purchase_order_lines.item_id` + `procurement_orders.item_id` |
| `items[].description/qty/unit/unitCost/lineTotal` | line columns + requisition description/qty |
| `documentNumber` / `poNumber` | `document_number` |
| Header dates / delivery / payment | matching header columns |
| Form totals | `subtotal` / `tax` / `total` on header |

## Data mapping (GRN form → canonical)

| Form field | Posted target |
|------------|----------------|
| `purchaseOrderId` | lines via `procurement_purchase_order_lines.fulfillment_order_id` → receipts |
| `locationId` | `procurement_receipts` / stock movement destination |

## Posting permission matrix

| Action | Permission |
|--------|------------|
| Approve form | `workflow.approve` (scope) |
| Post PO | `procurement.order` |
| Post GRN | `procurement.receive` |
| Post supplier invoice | Finance record path + procurement match as implemented |

Approver without posting permission: approval succeeds; form may sit in `approved_pending_posting` / `posting_failed` until a permitted actor retries.

## Deferred Finance templates

`payment_voucher` and `petty_cash` return `form_posting_not_supported` (400). UI must not imply successful financial posting. Before implementation: confirm Finance payment/journal APIs and idempotent payment recording (see `recordFinanceInvoice` pattern in supplier invoice handler).

## Deployment / rollback (when authorized)

1. Apply `0085` then `0086` on target Postgres (`pnpm db:apply-forms-0085` + apply script for 0086).
2. Deploy server + web together (new operational routes + workbench fields).
3. Rollback: revert app deploy; DB rollback is non-destructive (new tables/columns may remain).

## Known limitations

- GRN posting receives full fulfilment order quantities; form line `qtyReceived` is audit-only until partial receipt schema exists.
- `posting_in_progress` stuck after hard crash requires operational fix (manual status) — rare within single HTTP transaction design.

## Changed files (this tranche)

See `git diff --stat` against `bf23591` for the exact inventory at commit time.
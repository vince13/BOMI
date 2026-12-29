import { ApiException } from "../../../../../api/api-exception";
import type { SessionQueryClient } from "../../../../../infrastructure/database/authorised-session";
import { recordFinanceInvoice } from "../../../../finance/application/post-finance-journal";
import { requirePermission } from "../../../../organisation/application/require-permission";
import type { FormRow } from "../../forms";
import { insertDocumentLink } from "../document-links";
import { resolveOperationalScope } from "../resolve-operational-scope";

export async function postSupplierInvoiceForm(
  client: SessionQueryClient,
  form: FormRow,
): Promise<{ invoiceId: string }> {
  const { scopeType, scopeId } = resolveOperationalScope(form);
  await requirePermission(client, {
    table: "finance_permission_grants",
    permissionCode: "finance.record_invoice",
    scopeType,
    scopeId,
  });

  const data =
    typeof form.data === "object" && form.data !== null ? (form.data as Record<string, unknown>) : {};
  const amount =
    form.total !== null && form.total !== undefined
      ? String(form.total)
      : typeof data.amount === "string"
        ? data.amount
        : "";
  const currency =
    typeof form.currency === "string" && form.currency.trim()
      ? form.currency.trim()
      : typeof data.currency === "string" && data.currency.trim()
        ? data.currency.trim()
        : "NGN";
  const description =
    typeof data.invoiceNumber === "string" && data.invoiceNumber.trim()
      ? `Supplier invoice ${data.invoiceNumber.trim()}`
      : "Supplier invoice from approved form";

  if (!amount || Number(amount) < 0) {
    throw new ApiException(400, "form_posting_validation", "Invoice amount is required.");
  }

  const result = await recordFinanceInvoice(client, {
    amount,
    currencyCode: currency,
    description,
    scopeType,
    scopeId,
  });
  if (!result.ok || !result.id) {
    throw new ApiException(403, "permission_denied", "Finance invoice recording was refused.");
  }

  await insertDocumentLink(client, {
    instanceId: form.id,
    entityType: "finance_invoice",
    entityId: result.id,
    relation: "source",
  });

  const receiptId = typeof data.receiptId === "string" ? data.receiptId.trim() : "";
  if (receiptId) {
    await requirePermission(client, {
      table: "procurement_permission_grants",
      permissionCode: "procurement.match_invoice",
      scopeType,
      scopeId,
    });
    await client.query(
      `INSERT INTO procurement_invoice_matches (tenant_id, receipt_id, invoice_id, scope_type, scope_id, owner_user_account_id)
       SELECT bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4::uuid, bomi.current_user_account_id()
       ON CONFLICT (tenant_id, receipt_id, invoice_id) DO NOTHING`,
      [receiptId, result.id, scopeType, scopeId],
    );
  }

  return { invoiceId: result.id };
}
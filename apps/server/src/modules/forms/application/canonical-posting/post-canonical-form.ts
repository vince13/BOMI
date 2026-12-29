import { ApiException } from "../../../../api/api-exception";
import type { SessionQueryClient } from "../../../../infrastructure/database/authorised-session";
import type { FormRow } from "../forms";
import { POSTING_IDEMPOTENCY_KEY, formRequiresCanonicalPosting } from "./constants";
import { beginPostingAttempt, completePostingAttempt, recoverStalePostingState } from "./idempotency";
import { postGoodsReceivedNoteForm } from "./handlers/goods-received-note";
import { postPurchaseOrderForm } from "./handlers/purchase-order";
import { postSupplierInvoiceForm } from "./handlers/supplier-invoice";

async function dispatchPosting(client: SessionQueryClient, form: FormRow): Promise<void> {
  switch (form.template_code) {
    case "purchase_order":
      await postPurchaseOrderForm(client, form);
      return;
    case "goods_received_note":
      await postGoodsReceivedNoteForm(client, form);
      return;
    case "supplier_invoice_control":
      await postSupplierInvoiceForm(client, form);
      return;
    case "payment_voucher":
    case "petty_cash":
      throw new ApiException(
        400,
        "form_posting_not_supported",
        "Finance posting for this template is not enabled yet. Approval is recorded; operational posting requires a follow-up release.",
      );
    default:
      throw new ApiException(400, "form_posting_validation", "This template does not require canonical posting.");
  }
}

export async function postCanonicalForm(
  client: SessionQueryClient,
  form: FormRow,
): Promise<FormRow> {
  if (!formRequiresCanonicalPosting(form.template_code)) {
    throw new ApiException(400, "form_posting_validation", "This form does not use canonical posting.");
  }
  if (!["approved_pending_posting", "posting_failed", "posting_in_progress"].includes(form.status)) {
    throw new ApiException(409, "form_posting_state", "Form is not ready for posting.");
  }

  await client.query(
    `SELECT id FROM form_instances
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()
      FOR UPDATE`,
    [form.id],
  );
  await recoverStalePostingState(client, form.id);

  const gate = await beginPostingAttempt(client, form.id);
  if (gate === "already_succeeded") {
    return markPosted(client, form.id, null);
  }
  if (gate === "in_progress") {
    throw new ApiException(409, "form_posting_in_progress", "Posting is already in progress.");
  }

  const progressed = await client.query<{ id: string }>(
    `UPDATE form_instances
        SET status = 'posting_in_progress', posting_attempted_at = now(), posting_error = NULL
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()
        AND status IN ('approved_pending_posting', 'posting_failed')
      RETURNING id`,
    [form.id],
  );
  if (progressed.rowCount === 0) {
    const current = await client.query<{ status: string }>(
      `SELECT status FROM form_instances
        WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
      [form.id],
    );
    const status = current.rows[0]?.status;
    if (status === "posted") {
      return markPosted(client, form.id, null);
    }
    throw new ApiException(
      409,
      "form_posting_in_progress",
      "Posting is already in progress for this form.",
    );
  }

  try {
    await client.query("SAVEPOINT canonical_posting");
    try {
      await dispatchPosting(client, form);
      await client.query("RELEASE SAVEPOINT canonical_posting");
    } catch (dispatchError) {
      await client.query("ROLLBACK TO SAVEPOINT canonical_posting");
      throw dispatchError;
    }
    await completePostingAttempt(client, form.id, { ok: true });
    return markPosted(client, form.id, null);
  } catch (cause) {
    const message =
      cause instanceof ApiException
        ? cause.message
        : cause instanceof Error
          ? cause.message
          : "Canonical posting failed.";
    await completePostingAttempt(client, form.id, { ok: false, message });
    const failed = await client.query<FormRow>(
      `UPDATE form_instances
          SET status = 'posting_failed', posting_error = $2
        WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()
        RETURNING *`,
      [form.id, message.slice(0, 2000)],
    );
    const row = failed.rows[0];
    if (!row) throw cause;
    if (cause instanceof ApiException) throw cause;
    throw new ApiException(409, "form_posting_failed", message);
  }
}

async function markPosted(
  client: SessionQueryClient,
  formId: string,
  postingError: string | null,
): Promise<FormRow> {
  const r = await client.query<FormRow>(
    `UPDATE form_instances
        SET status = 'posted',
            posted_at = coalesce(posted_at, now()),
            posting_error = $2,
            posting_attempted_at = now()
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()
      RETURNING *`,
    [formId, postingError],
  );
  const row = r.rows[0];
  if (!row) {
    throw new ApiException(404, "form_not_found", "Form was not found after posting.");
  }
  return row;
}

export { POSTING_IDEMPOTENCY_KEY };
import type { OrganisationNodeType } from "@bomi/contracts";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export interface FinanceJournalLineRequest {
  accountId: string;
  debit: string;
  credit: string;
}

export interface PostedJournalRequest {
  scopeType: OrganisationNodeType;
  scopeId: string;
  currencyCode: string;
  lines: FinanceJournalLineRequest[];
}

export interface FinanceInvoiceRequest {
  amount: string;
  currencyCode: string;
  description: string;
  scopeType: OrganisationNodeType;
  scopeId: string;
  evidenceObjectId?: string;
}

type FinanceFailure = "finance_access_not_granted" | "finance_journal_unbalanced";
type FinanceResult = { ok: true; id?: string; journalId?: string } | { ok: false; reason: FinanceFailure };

function financeReason(error: unknown): FinanceFailure | null {
  if (!(error instanceof Error) || !("code" in error)) {
    return null;
  }
  const code = (error as { code?: string }).code;
  if (code === "23514" && (error.message.includes("must balance") || error.message.includes("debit or a credit"))) {
    return "finance_journal_unbalanced";
  }
  if (code === "42501" || code === "23514") {
    return "finance_access_not_granted";
  }
  return null;
}

/**
 * Posts one balanced journal. The database checks the session actor's finance.post grant.
 * This argument has no actor id. The journal is the actual and does not create an invoice or a payment.
 */
export async function postFinanceJournal(
  client: SessionQueryClient,
  request: PostedJournalRequest,
): Promise<{ ok: true; journalId: string } | { ok: false; reason: FinanceFailure }> {
  try {
    const recorded = await client.query<{ journal_id: string }>(
      `SELECT bomi.record_posted_journal($1, $2::uuid, $3, $4::jsonb) AS journal_id`,
      [
        request.scopeType,
        request.scopeId,
        request.currencyCode,
        JSON.stringify(
          request.lines.map((line) => ({
            account_id: line.accountId,
            debit: line.debit,
            credit: line.credit,
          })),
        ),
      ],
    );
    const journalId = recorded.rows[0]?.journal_id;
    if (typeof journalId !== "string") {
      return { ok: false, reason: "finance_access_not_granted" };
    }
    return { ok: true, journalId };
  } catch (error) {
    const reason = financeReason(error);
    if (reason) {
      return { ok: false, reason };
    }
    throw error;
  }
}

/**
 * Records an invoice. The database checks the session actor's finance.record_invoice grant.
 * This argument has no actor id. The insert does not create a payment or a journal.
 */
export async function recordFinanceInvoice(
  client: SessionQueryClient,
  request: FinanceInvoiceRequest,
): Promise<FinanceResult> {
  try {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO finance_invoices
         (tenant_id, amount, currency_code, description, scope_type, scope_id, evidence_object_id)
       SELECT bomi.current_tenant_id(), $1::numeric, $2, $3, $4, $5::uuid, $6::uuid
       RETURNING id`,
      [
        request.amount,
        request.currencyCode,
        request.description,
        request.scopeType,
        request.scopeId,
        request.evidenceObjectId ?? null,
      ],
    );
    return { ok: true, id: inserted.rows[0]?.id ?? "" };
  } catch (error) {
    const reason = financeReason(error);
    if (reason === "finance_access_not_granted") {
      return { ok: false, reason };
    }
    if (reason) {
      return { ok: false, reason: "finance_access_not_granted" };
    }
    throw error;
  }
}

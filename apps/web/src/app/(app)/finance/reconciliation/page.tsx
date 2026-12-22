import Link from "next/link";
import { apiGet } from "../../../../lib/api.server";
import { listNodes, listPermissions, canAny } from "../../../../lib/organisation.server";
import { PageHeader } from "../../../../components/PageHeader";
import { ReportingScopePanel } from "../../../../components/ReportingScopePanel";
import { DataTable } from "../../../../components/DataTable";
import { Unavailable } from "../../../../components/DataPanel";

export const dynamic = "force-dynamic";

const INVOICE_SETTLEMENT_LABEL: Record<string, string> = {
  matched: "Matched (fully paid)",
  partial: "Partially paid",
  unmatched: "Unpaid",
};

type Reconciliation = {
  scope: { type: string; id: string };
  period: { start: string; end: string };
  criteria: Record<string, string>;
  invoices: {
    invoiceId: string;
    description: string;
    currencyCode: string;
    invoiceAmount: string;
    paidAmount: string;
    settlement: string;
    createdAt: string;
  }[];
  ledgerAccounts: {
    accountId: string;
    code: string;
    name: string;
    debitTotal: string;
    creditTotal: string;
  }[];
  journalActivity: { postedJournalCount: string; journalLineCount: string };
};

export default async function FinanceReconciliationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const nodes = await listNodes();
  const permissions = await listPermissions();
  const canFinance = permissions.ok && canAny(permissions.data, "finance.read", nodes);
  const business = nodes.find((n) => n.scopeType === "business") ?? nodes[0];
  const scopeType = typeof sp.scopeType === "string" ? sp.scopeType : business?.scopeType ?? "business";
  const scopeId = typeof sp.scopeId === "string" ? sp.scopeId : business?.id ?? "";
  const today = new Date().toISOString().slice(0, 10);
  const periodStart =
    typeof sp.periodStart === "string" ? sp.periodStart : new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const periodEnd = typeof sp.periodEnd === "string" ? sp.periodEnd : today;

  let data: Reconciliation | null = null;
  if (canFinance && scopeId) {
    const qs = new URLSearchParams({ scopeType, scopeId, periodStart, periodEnd });
    const res = await apiGet<Reconciliation>(
      `/api/v1/operational/reporting/finance-reconciliation?${qs.toString()}`,
    );
    if (res.ok) data = res.data;
  }

  return (
    <main>
      <PageHeader
        title="Finance reconciliation"
        description="Check whether invoices are fully paid, partly paid, or still open, and see ledger posting totals for the dates you pick. Nothing on this page can be edited."
      />
      <p className="mb-4 text-sm">
        <Link href="/finance" className="underline">
          Finance workspace
        </Link>
        {" · "}
        <Link href="/reporting" className="underline">
          Reporting dashboards
        </Link>
      </p>
      {!canFinance ? (
        <p role="status" className="rounded border p-4 text-sm">
          `finance.read` is required at this scope.
        </p>
      ) : (
        <>
          <ReportingScopePanel
            nodes={nodes}
            defaultScopeType={scopeType}
            defaultScopeId={scopeId}
            defaultPeriodStart={periodStart}
            defaultPeriodEnd={periodEnd}
            basePath="/finance/reconciliation"
          />
          {!data ? (
            <Unavailable
              result={{
                ok: false,
                status: 403,
                code: "permission_denied",
                message: "Reconciliation data unavailable.",
              }}
            />
          ) : (
            <>
              <section className="mb-6 rounded-xl border bg-white/70 p-4 text-sm">
                <h2 className="font-semibold">How this report works</h2>
                <p className="mt-2 leading-relaxed">{data.criteria.invoiceSettlement}</p>
                <p className="mt-2 leading-relaxed">{data.criteria.ledgerTotals}</p>
                <p className="mt-3 text-[var(--bomi-text-muted)]">
                  In this period: {data.journalActivity.postedJournalCount}{" "}
                  {Number(data.journalActivity.postedJournalCount) === 1 ? "journal entry" : "journal entries"}{" "}
                  posted ({data.journalActivity.journalLineCount}{" "}
                  {Number(data.journalActivity.journalLineCount) === 1 ? "line" : "lines"} in total).
                </p>
              </section>
              <DataTable
                title="Invoice settlement"
                description="Invoices created in the selected dates, with payments recorded against each one in this scope."
                result={{
                  ok: true,
                  data: data.invoices.map((row) => ({
                    settlement: INVOICE_SETTLEMENT_LABEL[row.settlement] ?? row.settlement,
                    description: row.description,
                    invoice_amount: row.invoiceAmount,
                    paid_amount: row.paidAmount,
                    currency_code: row.currencyCode,
                    created_at: row.createdAt,
                  })),
                }}
                columns={["settlement", "description", "invoice_amount", "paid_amount", "currency_code", "created_at"]}
                empty="No invoices in this period."
                testId="reconciliation-invoices"
              />
              <DataTable
                title="Ledger activity by account"
                description="Debit and credit totals per account from journals posted in the selected period."
                result={{
                  ok: true,
                  data: data.ledgerAccounts.map((row) => ({
                    code: row.code,
                    name: row.name,
                    debit_total: row.debitTotal,
                    credit_total: row.creditTotal,
                  })),
                }}
                columns={["code", "name", "debit_total", "credit_total"]}
                empty="No ledger accounts visible."
                testId="reconciliation-ledger"
              />
            </>
          )}
        </>
      )}
    </main>
  );
}
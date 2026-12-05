import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { JournalForm } from "../../../components/JournalForm";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";
export const dynamic = "force-dynamic";
export default async function FinanceWorkspace() {
  const [nodes, ps, accounts, journals, lines, invoices, payments, budgets, commitments] =
    await Promise.all([
      listNodes(),
      listPermissions(),
      apiGet<JsonRecord[]>("/api/v1/operational/finance/ledger-accounts"),
      apiGet<JsonRecord[]>("/api/v1/operational/finance/journals"),
      apiGet<JsonRecord[]>("/api/v1/operational/finance/journal-lines"),
      apiGet<JsonRecord[]>("/api/v1/operational/finance/invoices"),
      apiGet<JsonRecord[]>("/api/v1/operational/finance/payments"),
      apiGet<JsonRecord[]>("/api/v1/operational/finance/budgets"),
      apiGet<JsonRecord[]>("/api/v1/operational/finance/commitments"),
    ]);
  const permissions = ps.ok ? ps.data : [];
  return (
    <main>
      <PageHeader
        title="Finance"
        description="One authoritative ledger. Posted journal actuals, invoices, available payment/budget/commitment records and history are separate. No payment is invented from an invoice."
      />
      <DataPanel
        title="Ledger accounts"
        result={accounts}
        columns={[
          "code",
          "name",
          "account_type",
          "status",
          "currency_code",
          "scope_type",
          "scope_id",
        ]}
      />
      <DataPanel
        title="Posted journals"
        result={journals}
        columns={[
          "created_at",
          "currency_code",
          "status",
          "scope_type",
          "scope_id",
          "owner_user_account_id",
        ]}
      />
      <DataPanel
        title="Journal lines / transaction history"
        result={lines}
        columns={[
          "journal_id",
          "account_id",
          "debit_amount",
          "credit_amount",
          "scope_type",
          "scope_id",
        ]}
      />
      <DataPanel
        title="Invoices"
        result={invoices}
        columns={[
          "created_at",
          "amount",
          "currency_code",
          "description",
          "evidence_object_id",
          "scope_type",
          "scope_id",
        ]}
      />
      <DataPanel
        title="Payments (read-only)"
        result={payments}
        columns={["created_at", "amount", "currency_code", "invoice_id", "scope_type", "scope_id"]}
      />
      <DataPanel
        title="Budgets (read-only)"
        result={budgets}
        columns={["account_id", "amount", "currency_code", "scope_type", "scope_id"]}
      />
      <DataPanel
        title="Commitments (read-only)"
        result={commitments}
        columns={["account_id", "amount", "currency_code", "scope_type", "scope_id"]}
      />
      {canAny(permissions, "finance.manage_accounts", nodes) && (
        <ApiForm
          title="Open ledger account"
          endpoint="/api/bomi/business-control/finance/ledger-accounts"
          nodes={nodes}
          fields={[
            { name: "code", label: "Account code", required: true },
            { name: "name", label: "Account name", required: true },
            {
              name: "accountType",
              label: "Account type",
              type: "select",
              options: ["asset", "liability", "equity", "income", "expense"],
            },
          ]}
          submitLabel="Open account"
        />
      )}
      {canAny(permissions, "finance.post", nodes) && (
        <JournalForm
          title="Post balanced journal"
          endpoint="/api/bomi/business-control/finance/journals"
          nodes={nodes}
        />
      )}
      {canAny(permissions, "finance.record_invoice", nodes) && (
        <ApiForm
          title="Record invoice"
          endpoint="/api/bomi/business-control/finance/invoices"
          nodes={nodes}
          fields={[
            {
              name: "amount",
              label: "Amount",
              required: true,
              type: "number",
              min: "0.0001",
              step: "0.0001",
            },
            { name: "currencyCode", label: "Currency", required: true, placeholder: "USD" },
            { name: "description", label: "Description", required: true },
            {
              name: "evidenceObjectId",
              label: "Evidence UUID",
              type: "uuid",
              help: "Reference only; not proof of bytes.",
            },
          ]}
          submitLabel="Record invoice"
        />
      )}
    </main>
  );
}

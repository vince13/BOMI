import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import {
  evidenceToOptions,
  invoicesToOptions,
  ledgerAccountsToOptions,
} from "../../../lib/entity-options";
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { JournalForm } from "../../../components/JournalForm";
import { PageHeader } from "../../../components/PageHeader";
import { ModuleIntelligencePanel } from "../../../components/intelligence/ModuleIntelligencePanel";
import { ContentSection } from "../../../components/ContentSection";
import { PageBreadcrumbs } from "../../../components/PageBreadcrumbs";
import { WriteAccessCallout } from "../../../components/WriteAccessCallout";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

export default async function FinanceWorkspace() {
  const [nodes, ps, accounts, journals, lines, invoices, payments, budgets, commitments, evidence] =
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
      apiGet<JsonRecord[]>("/api/v1/evidence/objects"),
    ]);
  const permissions = ps.ok ? ps.data : [];
  const canManageAccounts = canAny(permissions, "finance.manage_accounts", nodes);
  const canPost = canAny(permissions, "finance.post", nodes);
  const canRecordInvoice = canAny(permissions, "finance.record_invoice", nodes);
  const canRecordPayment = canAny(permissions, "finance.record_payment", nodes);
  const accountOpts = accounts.ok ? ledgerAccountsToOptions(accounts.data) : [];
  const evidenceOpts = evidence.ok ? evidenceToOptions(evidence.data) : [];
  const invoiceOpts = invoices.ok ? invoicesToOptions(invoices.data) : [];
  const accountLabels = accounts.ok ? labelMap(accounts.data, "id", ["code", "name"]) : new Map();
  const journalLabels = journals.ok ? labelMap(journals.data, "id", ["currency_code"]) : new Map();
  const invoiceLabels = invoices.ok ? labelMap(invoices.data, "id", ["description"]) : new Map();
  const evidenceLabels = evidence.ok ? labelMap(evidence.data, "id", ["object_key"]) : new Map();

  const linesDisplay = lines.ok
    ? enrichRowLabels(lines.data, [
        { sourceKey: "account_id", targetKey: "account_label", lookup: accountLabels },
        { sourceKey: "journal_id", targetKey: "journal_label", lookup: journalLabels },
      ])
    : [];
  const paymentsDisplay = payments.ok
    ? enrichRowLabels(payments.data, [
        { sourceKey: "invoice_id", targetKey: "invoice_label", lookup: invoiceLabels },
        { sourceKey: "account_id", targetKey: "account_label", lookup: accountLabels },
      ])
    : [];
  const budgetsDisplay = budgets.ok
    ? enrichRowLabels(budgets.data, [
        { sourceKey: "account_id", targetKey: "account_label", lookup: accountLabels },
      ])
    : [];
  const commitmentsDisplay = commitments.ok
    ? enrichRowLabels(commitments.data, [
        { sourceKey: "account_id", targetKey: "account_label", lookup: accountLabels },
      ])
    : [];
  const invoicesDisplay = invoices.ok
    ? enrichRowLabels(invoices.data, [
        {
          sourceKey: "evidence_object_id",
          targetKey: "evidence_label",
          lookup: evidenceLabels,
        },
      ])
    : [];

  const canFinanceWrite = canManageAccounts || canPost || canRecordInvoice || canRecordPayment;

  const formButton = { variant: "text" as const };

  return (
    <main>
      <PageHeader
        title="Finance"
        description="One authoritative ledger. Posted journal actuals, invoices, available payment/budget/commitment records and history are separate. No payment is invented from an invoice."
      />
      <ModuleIntelligencePanel moduleKey="finance" nodes={nodes} permissions={permissions} />
      <PageBreadcrumbs
        items={[
          { href: "/finance", label: "Finance" },
          { href: "/finance/reconciliation", label: "Reconciliation" },
        ]}
      />
      <ContentSection title="Ledger">
        <DataPanel
          title="Ledger accounts"
          description="Chart of accounts you post to — assets, liabilities, income, and expenses for this scope."
          className="mt-0"
          result={accounts}
          columns={["code", "name", "account_type", "status", "currency_code", "scope_type"]}
          create={
            canManageAccounts
              ? {
                  ...formButton,
                  label: "Open ledger account",
                  form: (
                    <ApiForm
                      title="Open ledger account"
                      endpoint="/api/bomi/business-control/finance/ledger-accounts"
                      nodes={nodes}
                      fields={[
                        {
                          name: "code",
                          label: "Account code",
                          required: true,
                          placeholder: "Unique chart ID, e.g. 6100",
                        },
                        {
                          name: "name",
                          label: "Account name",
                          required: true,
                          placeholder: "Descriptive label, e.g. Office supplies",
                        },
                        {
                          name: "accountType",
                          label: "Account type",
                          type: "select",
                          options: ["asset", "liability", "equity", "income", "expense"],
                        },
                      ]}
                      submitLabel="Open account"
                    />
                  ),
                }
              : undefined
          }
        />
        <DataPanel
          title="Posted journals"
          description="Balanced debit/credit entries that update the ledger; each journal is a dated posting batch."
          className="mt-0"
          result={journals}
          columns={["created_at", "currency_code", "status", "scope_type"]}
          create={
            canPost
              ? {
                  ...formButton,
                  label: "Post journal",
                  form: (
                    <JournalForm
                      title="Post balanced journal"
                      endpoint="/api/bomi/business-control/finance/journals"
                      nodes={nodes}
                      ledgerAccountOptions={accountOpts}
                    />
                  ),
                }
              : undefined
          }
        />
        <DataPanel
          title="Journal lines"
          description="Line-by-line detail of posted journals — which account was debited or credited and by how much."
          className="mt-0"
          result={lines.ok ? { ok: true as const, data: linesDisplay } : lines}
          columns={[
            "journal_label",
            "account_label",
            "debit_amount",
            "credit_amount",
            "scope_type",
          ]}
        />
      </ContentSection>
      <ContentSection title="Payables & planning (read where noted)">
        <DataPanel
          title="Invoices"
          description="Money owed to or from the business; recording an invoice does not pay it or post the ledger."
          className="mt-0"
          result={invoices.ok ? { ok: true as const, data: invoicesDisplay } : invoices}
          columns={[
            "created_at",
            "amount",
            "currency_code",
            "description",
            "evidence_label",
            "scope_type",
          ]}
          create={
            canRecordInvoice
              ? {
                  ...formButton,
                  label: "Record invoice",
                  form: (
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
                        {
                          name: "currencyCode",
                          label: "Currency",
                          required: true,
                          placeholder: "USD",
                        },
                        { name: "description", label: "Description", required: true },
                        {
                          name: "evidenceObjectId",
                          label: "Supporting evidence (optional)",
                          type: "entity",
                          entityOptions: evidenceOpts,
                          help:
                            evidenceOpts.length > 0
                              ? "Link existing evidence metadata."
                              : "No evidence visible yet at your scopes.",
                        },
                      ]}
                      submitLabel="Record invoice"
                    />
                  ),
                }
              : undefined
          }
        />
        <DataPanel
          title="Payments"
          description="Cash or bank outflows linked to invoices when relevant; separate from journal posting."
          className="mt-0"
          result={payments.ok ? { ok: true as const, data: paymentsDisplay } : payments}
          columns={["created_at", "amount", "currency_code", "invoice_label", "scope_type"]}
          create={
            canRecordPayment
              ? {
                  ...formButton,
                  label: "Record payment",
                  form: (
                    <ApiForm
                      title="Record payment"
                      description="A payment is separate from an invoice and does not post a journal."
                      endpoint="/api/bomi/business-control/finance/payments"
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
                        {
                          name: "currencyCode",
                          label: "Currency",
                          required: true,
                          placeholder: "NGN",
                        },
                        { name: "description", label: "Description", required: true },
                        {
                          name: "invoiceId",
                          label: "Linked invoice (optional)",
                          type: "entity",
                          entityOptions: invoiceOpts,
                        },
                        {
                          name: "evidenceObjectId",
                          label: "Supporting evidence (optional)",
                          type: "entity",
                          entityOptions: evidenceOpts,
                        },
                      ]}
                      submitLabel="Record payment"
                      testId="form-record-payment"
                    />
                  ),
                }
              : undefined
          }
        />
        <DataPanel
          title="Budgets (read-only)"
          description="Planned spending limits by account for comparison against actuals — view only here."
          className="mt-0"
          result={budgets.ok ? { ok: true as const, data: budgetsDisplay } : budgets}
          columns={["account_label", "amount", "currency_code", "scope_type"]}
        />
        <DataPanel
          title="Commitments (read-only)"
          description="Obligations already earmarked against accounts (for example orders approved but not yet spent)."
          className="mt-0"
          result={commitments.ok ? { ok: true as const, data: commitmentsDisplay } : commitments}
          columns={["account_label", "amount", "currency_code", "scope_type"]}
        />
      </ContentSection>
      {!canFinanceWrite ? (
        <WriteAccessCallout>
          You can browse ledger and invoice lists when reads are granted. To record payments or
          invoices, ask a tenant administrator to apply a role template (for example operations
          admin) in{" "}
          <a href="/management/access" className="font-medium text-[var(--bomi-copper)]">
            Access & permissions
          </a>
          .
        </WriteAccessCallout>
      ) : null}
    </main>
  );
}

import { loadConsWorkspace } from "../../../../lib/cons-workspace.server";
import { ConsPageIntro } from "../../../../components/cons/ConsPageIntro";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";

export const dynamic = "force-dynamic";

export default async function ConstructionCommercialPage() {
  const ws = await loadConsWorkspace();

  return (
    <main>
      <ConsPageIntro
        title="Commercial (BOQ & project budgets)"
        description="P10-C4 tranche: versioned bills of quantities and project budget envelopes. Amounts are informative and do not post to the shared ledger."
      />
      {!ws.manageBoq && !ws.manageBudget ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm" role="status">
          `construction.manage_boq` or `construction.manage_budget` is required to record commercial
          structure.
        </p>
      ) : null}
      <DataTable
        title="BOQ versions"
        result={ws.boqVersions}
        columns={[
          { key: "project_id", label: "Project ref" },
          { key: "version_number", label: "Version" },
          { key: "title", label: "Title" },
          { key: "created_at", label: "Created" },
        ]}
        empty="No BOQ versions recorded yet."
        testId="cons-boq-versions-table"
      />
      <DataTable
        title="BOQ lines"
        result={ws.display.boqLines}
        columns={[
          { key: "boq_version_label", label: "BOQ version" },
          { key: "line_number", label: "Line" },
          { key: "description", label: "Description" },
          { key: "quantity", label: "Qty" },
          { key: "unit_rate", label: "Unit rate" },
        ]}
        empty="No BOQ lines recorded yet."
        testId="cons-boq-lines-table"
      />
      <DataTable
        title="Project budgets"
        result={ws.projectBudgets}
        columns={[
          { key: "project_id", label: "Project ref" },
          { key: "version_number", label: "Version" },
          { key: "currency_code", label: "Currency" },
          { key: "created_at", label: "Created" },
        ]}
        empty="No project budgets recorded yet."
        testId="cons-project-budgets-table"
      />
      <DataTable
        title="Project budget lines"
        result={ws.display.projectBudgetLines}
        columns={[
          { key: "budget_label", label: "Budget" },
          { key: "line_number", label: "Line" },
          { key: "description", label: "Description" },
          { key: "amount", label: "Amount" },
        ]}
        empty="No budget lines recorded yet."
      />
      {ws.manageBoq && (
        <>
          <ApiForm
            title="Create BOQ version"
            endpoint="/api/bomi/construction/boq-versions"
            nodes={ws.nodes}
            fields={[
              {
                name: "projectId",
                label: "Project",
                required: true,
                type: "remoteEntity",
                remoteListKind: "cons-projects",
              },
              {
                name: "versionNumber",
                label: "Version number",
                required: true,
                type: "number",
                min: "1",
                step: "1",
              },
              { name: "title", label: "Title", required: true },
            ]}
            submitLabel="Create BOQ version"
            testId="form-cons-boq-version"
          />
          <ApiForm
            title="Add BOQ line"
            endpoint="/api/bomi/construction/boq-lines"
            nodes={ws.nodes}
            fields={[
              {
                name: "boqVersionId",
                label: "BOQ version",
                required: true,
                type: "remoteEntity",
                remoteListKind: "cons-boq-versions",
              },
              {
                name: "lineNumber",
                label: "Line number",
                required: true,
                type: "number",
                min: "1",
                step: "1",
              },
              { name: "description", label: "Description", required: true },
              { name: "unit", label: "Unit", required: true },
              {
                name: "quantity",
                label: "Quantity",
                required: true,
                type: "number",
                min: "0.0001",
                step: "0.0001",
              },
              {
                name: "unitRate",
                label: "Unit rate",
                required: true,
                type: "number",
                min: "0",
                step: "0.0001",
              },
            ]}
            submitLabel="Add BOQ line"
            testId="form-cons-boq-line"
          />
        </>
      )}
      {ws.manageBudget && (
        <>
          <ApiForm
            title="Create project budget version"
            endpoint="/api/bomi/construction/project-budgets"
            nodes={ws.nodes}
            fields={[
              {
                name: "projectId",
                label: "Project",
                required: true,
                type: "remoteEntity",
                remoteListKind: "cons-projects",
              },
              {
                name: "versionNumber",
                label: "Version number",
                required: true,
                type: "number",
                min: "1",
                step: "1",
              },
              { name: "currencyCode", label: "Currency (ISO)", required: true },
            ]}
            submitLabel="Create project budget"
            testId="form-cons-project-budget"
          />
          <ApiForm
            title="Add project budget line"
            endpoint="/api/bomi/construction/project-budget-lines"
            nodes={ws.nodes}
            fields={[
              {
                name: "projectBudgetId",
                label: "Project budget",
                required: true,
                type: "remoteEntity",
                remoteListKind: "cons-project-budgets",
              },
              {
                name: "lineNumber",
                label: "Line number",
                required: true,
                type: "number",
                min: "1",
                step: "1",
              },
              { name: "description", label: "Description", required: true },
              {
                name: "amount",
                label: "Amount",
                required: true,
                type: "number",
                min: "0",
                step: "0.0001",
              },
            ]}
            submitLabel="Add budget line"
          />
        </>
      )}
    </main>
  );
}
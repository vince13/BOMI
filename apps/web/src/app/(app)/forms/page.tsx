import Link from "next/link";
import { apiGet } from "../../../lib/api.server";
import { canAny, canTenant, listNodes, listPermissions } from "../../../lib/organisation.server";
import { Callout } from "../../../components/Callout";
import { ContentSection } from "../../../components/ContentSection";
import { FormCreate } from "../../../components/forms/FormCreate";
import { PageHeader } from "../../../components/PageHeader";
import { SurfaceCard } from "../../../components/SurfaceCard";
import { formatDateTime } from "../../../lib/format";
import { statusLabel, type FormRow, type FormTemplateRow } from "../../../lib/forms-schema";

export const dynamic = "force-dynamic";

const FILTERS = [
  { key: "", label: "All" },
  { key: "draft", label: "Draft" },
  { key: "submitted", label: "Submitted" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "void", label: "Void" },
];

function amount(row: FormRow): string {
  if (row.total === null || row.total === undefined || row.total === "") return "–";
  const numeric = Number(row.total);
  const text = Number.isFinite(numeric) ? numeric.toLocaleString() : String(row.total);
  return row.currency ? `${text} ${row.currency}` : text;
}

export default async function FormsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const status =
    typeof sp.status === "string" && FILTERS.some((f) => f.key === sp.status) ? sp.status : "";
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  const [forms, templates, nodes, permissions] = await Promise.all([
    apiGet<FormRow[]>(`/api/v1/forms${query}`),
    apiGet<FormTemplateRow[]>("/api/v1/forms/templates"),
    listNodes(),
    listPermissions(),
  ]);
  const p = permissions.ok ? permissions.data : [];
  const canCreate =
    permissions.ok && (canAny(p, "workflow.submit", nodes) || canTenant(p, "workflow.submit"));
  const templateRows = templates.ok ? templates.data : [];
  const templateLabels = new Map(
    templateRows.map((template) => [`${template.code}:${template.version}`, template.title]),
  );
  const scopeLabels = new Map(nodes.map((node) => [node.id, node.name]));
  const rows = forms.ok ? forms.data : [];

  return (
    <main>
      <PageHeader
        title="Forms & documents"
        description="Purchase orders, goods received notes, supplier invoices, payment vouchers, petty cash and daily expenses. Drafts never count; only approved forms are evidence for finance and reporting. You see forms at scopes you hold, forms you created, and forms shared with you read-only."
      />
      {!forms.ok ? (
        <Callout tone="warn" title={`Forms unavailable: ${forms.message}`}>
          Code {forms.code}. This is not an empty list – permissions are not guessed.
        </Callout>
      ) : null}
      {canCreate ? (
        <ContentSection title="New form">
          <FormCreate
            templates={templateRows.map((template) => ({
              code: template.code,
              title: template.title,
              version: template.version,
            }))}
            nodes={nodes}
            tenantAllowed={canTenant(p, "workflow.submit")}
          />
        </ContentSection>
      ) : (
        <Callout tone="info" title="Read-only">
          You can view forms visible to your scope. Starting or submitting a form needs{" "}
          <code>workflow.submit</code>.
        </Callout>
      )}

      <ContentSection
        title="Register"
        description="Every form keeps its revision, submitter and decision history. Use the status filters to narrow the list."
      >
        <div className="flex flex-wrap gap-2" role="navigation" aria-label="Form status filters">
          {FILTERS.map((filter) => {
            const href = filter.key ? `/forms?status=${filter.key}` : "/forms";
            const active = status === filter.key;
            return (
              <Link
                key={filter.key || "all"}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`rounded-full border px-3 py-1 text-sm ${
                  active
                    ? "border-[var(--bomi-ink)] bg-[var(--bomi-ink)] text-white"
                    : "border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] text-[var(--bomi-text)]"
                }`}
              >
                {filter.label}
              </Link>
            );
          })}
        </div>
        {forms.ok && rows.length === 0 ? (
          <SurfaceCard as="section">
            <p className="text-sm text-[var(--bomi-text-muted)]">
              No forms match this filter. Create a draft to begin.
            </p>
          </SurfaceCard>
        ) : null}
        {forms.ok && rows.length > 0 ? (
          <SurfaceCard as="section" padding="lg">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
                <caption className="sr-only">Forms visible to you</caption>
                <thead>
                  <tr>
                    {["Form", "Status", "Scope", "Total", "Submitted by", "Updated"].map(
                      (label) => (
                        <th
                          key={label}
                          scope="col"
                          className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                        >
                          {label}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-b border-[var(--bomi-border)] last:border-0">
                      <td className="px-3 py-2.5 align-top">
                        <Link href={`/forms/${row.id}`} className="font-medium underline">
                          {templateLabels.get(`${row.template_code}:${row.template_version}`) ??
                            row.template_code.replaceAll("_", " ")}
                        </Link>
                        <span className="mt-0.5 block text-xs text-[var(--bomi-text-muted)]">
                          v{row.template_version} · rev {row.revision} ·{" "}
                          {formatDateTime(row.created_at)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 align-top">{statusLabel(row.status)}</td>
                      <td className="px-3 py-2.5 align-top">
                        {row.scope_id ? (scopeLabels.get(row.scope_id) ?? "–") : "Tenant"}
                      </td>
                      <td className="px-3 py-2.5 align-top">{amount(row)}</td>
                      <td className="px-3 py-2.5 align-top">{row.submitter_name ?? "–"}</td>
                      <td className="px-3 py-2.5 align-top">{formatDateTime(row.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        ) : null}
      </ContentSection>
    </main>
  );
}

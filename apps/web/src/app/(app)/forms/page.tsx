import Link from "next/link";
import { Suspense } from "react";
import { apiGet } from "../../../lib/api.server";
import { canAny, canTenant, listNodes, listPermissions } from "../../../lib/organisation.server";
import { Callout } from "../../../components/Callout";
import { ContentSection } from "../../../components/ContentSection";
import { FormCreate } from "../../../components/forms/FormCreate";
import { FormRegisterFilters } from "../../../components/forms/FormRegisterFilters";
import { FormRegisterTable } from "../../../components/forms/FormRegisterTable";
import { PageHeader } from "../../../components/PageHeader";
import { SurfaceCard } from "../../../components/SurfaceCard";
import {
  buildFormRegisterApiQuery,
  parseFormRegisterSearchParams,
} from "../../../lib/form-register-query";
import { type FormRow, type FormTemplateRow } from "../../../lib/forms-schema";

export const dynamic = "force-dynamic";

export default async function FormsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const registerQuery = parseFormRegisterSearchParams(sp);
  const apiQuery = buildFormRegisterApiQuery(registerQuery);
  const [forms, templates, nodes, permissions, session] = await Promise.all([
    apiGet<FormRow[]>(`/api/v1/forms${apiQuery}`),
    apiGet<FormTemplateRow[]>("/api/v1/forms/templates"),
    listNodes(),
    listPermissions(),
    apiGet<{ userAccountId: string }>("/api/v1/auth/session"),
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
  const currentUserId = session.ok ? session.data.userAccountId : "";
  const holds = (code: string, scopeType: string, scopeId: string | null) =>
    p.some(
      (permission) =>
        permission.code === code &&
        permission.scope_type === scopeType &&
        (permission.scope_id ?? null) === (scopeId ?? null),
    );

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
        description="Owner is the person who created the draft. You can edit your own drafts; other people’s drafts stay view only unless they are waiting for your review."
      >
        <Suspense
          fallback={
            <div className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-5 text-sm text-[var(--bomi-text-muted)]">
              Loading filters…
            </div>
          }
        >
          <FormRegisterFilters
            values={{
              status: registerQuery.status,
              templateCode: registerQuery.templateCode,
              scopeId: registerQuery.scopeId,
              purchaseFrom: registerQuery.purchaseFrom,
              purchaseTo: registerQuery.purchaseTo,
              createdFrom: registerQuery.createdFrom,
              createdTo: registerQuery.createdTo,
              mine: registerQuery.mine,
              q: registerQuery.q,
            }}
            templates={templateRows.map((template) => ({
              code: template.code,
              title: template.title,
            }))}
            nodes={nodes}
            resultCount={rows.length}
          />
        </Suspense>
        {forms.ok && rows.length === 0 ? (
          <SurfaceCard as="section">
            <p className="text-sm text-[var(--bomi-text-muted)]">
              No forms match these filters. Try widening the dates or{" "}
              <Link href="/forms" className="underline">
                clear filters
              </Link>
              , or create a new draft.
            </p>
          </SurfaceCard>
        ) : null}
        {forms.ok && rows.length > 0 ? (
          <SurfaceCard as="section" padding="lg" className="mt-4">
            <FormRegisterTable
              rows={rows}
              templateLabels={templateLabels}
              scopeLabels={scopeLabels}
              currentUserId={currentUserId}
              holds={holds}
            />
          </SurfaceCard>
        ) : null}
      </ContentSection>
    </main>
  );
}

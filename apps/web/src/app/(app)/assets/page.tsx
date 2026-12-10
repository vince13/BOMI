import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { evidenceToOptions, journalsToOptions } from "../../../lib/entity-options";
import { ContentSection } from "../../../components/ContentSection";
import { DataTable } from "../../../components/DataTable";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
import { RecordPanel } from "../../../components/RecordPanel";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

export default async function AssetsWorkspace() {
  const [nodes, ps, assets, evidence, journals] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/operational/assets"),
    apiGet<JsonRecord[]>("/api/v1/evidence/objects"),
    apiGet<JsonRecord[]>("/api/v1/operational/finance/journals"),
  ]);
  const p = ps.ok ? ps.data : [];
  const evidenceOpts = evidence.ok ? evidenceToOptions(evidence.data) : [];
  const journalOpts = journals.ok ? journalsToOptions(journals.data) : [];
  const canRegister = canAny(p, "asset.register", nodes);

  return (
    <main>
      <PageHeader
        title="Assets"
        description="Shared asset register. Registration does not post a journal or replace stock items."
      />
      <ContentSection title="Register">
        <DataTable
          title="Shared assets"
          className="mt-0"
          result={assets}
          columns={[
            { key: "name", label: "Name" },
            { key: "scope_type", label: "Scope" },
            { key: "created_at", label: "Created" },
          ]}
          empty="No assets visible at your scopes."
        />
      </ContentSection>
      {canRegister ? (
        <RecordPanel title="Register asset" className="mt-10">
          <ApiForm
            title="New asset"
            endpoint="/api/bomi/business-control/assets"
            nodes={nodes}
            fields={[
              { name: "name", label: "Asset name", required: true },
              {
                name: "costJournalId",
                label: "Cost journal",
                type: "entity",
                entityOptions: journalOpts,
              },
              {
                name: "evidenceObjectId",
                label: "Supporting evidence",
                type: "entity",
                entityOptions: evidenceOpts,
                help: "Metadata reference when evidence is on file.",
              },
            ]}
            submitLabel="Register asset"
          />
        </RecordPanel>
      ) : null}
    </main>
  );
}
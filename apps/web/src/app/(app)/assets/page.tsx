import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { evidenceToOptions, journalsToOptions } from "../../../lib/entity-options";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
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
  return (
    <main>
      <PageHeader
        title="Assets"
        description="Shared asset register. Assets are not stock items; registration does not post a journal or imply ownership beyond recorded references."
      />
      <DataPanel
        title="Shared assets"
        result={assets}
        columns={[
          "name",
          "asset_owner_user_account_id",
          "cost_journal_id",
          "evidence_object_id",
          "scope_type",
          "scope_id",
          "created_at",
        ]}
      />
      {canAny(p, "asset.register", nodes) && (
        <ApiForm
          title="Register asset"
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
              help: "Metadata reference until R2 upload UI is live.",
            },
          ]}
          submitLabel="Register asset"
        />
      )}
    </main>
  );
}

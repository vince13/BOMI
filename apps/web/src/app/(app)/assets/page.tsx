import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";
export const dynamic = "force-dynamic";
export default async function AssetsWorkspace() {
  const [nodes, ps, assets] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/operational/assets"),
  ]);
  const p = ps.ok ? ps.data : [];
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
            { name: "costJournalId", label: "Cost journal UUID", type: "uuid" },
            {
              name: "evidenceObjectId",
              label: "Evidence UUID",
              type: "uuid",
              help: "Reference only; no evidence-byte verification.",
            },
          ]}
          submitLabel="Register asset"
        />
      )}
    </main>
  );
}

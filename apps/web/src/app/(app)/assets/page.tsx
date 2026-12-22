import Link from "next/link";
import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { evidenceToOptions, journalsToOptions } from "../../../lib/entity-options";
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { ContentSection } from "../../../components/ContentSection";
import { DataTable, type DataColumn } from "../../../components/DataTable";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
import { WriteAccessCallout } from "../../../components/WriteAccessCallout";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

const assetColumns: DataColumn[] = [
  { key: "name", label: "Name" },
  { key: "scope_type", label: "Scope" },
  { key: "cost_journal_label", label: "Cost journal" },
  { key: "evidence_label", label: "Evidence" },
  { key: "created_at", label: "Registered", format: "datetime" },
];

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
  const canRead = canAny(p, "asset.read", nodes);

  const journalLabels = journals.ok
    ? labelMap(journals.data, "id", ["currency_code", "status"])
    : new Map();
  const evidenceLabels = evidence.ok ? labelMap(evidence.data, "id", ["object_key"]) : new Map();

  const assetsDisplay =
    assets.ok
      ? {
          ok: true as const,
          data: enrichRowLabels(assets.data, [
            { sourceKey: "cost_journal_id", targetKey: "cost_journal_label", lookup: journalLabels },
            { sourceKey: "evidence_object_id", targetKey: "evidence_label", lookup: evidenceLabels },
          ]),
        }
      : assets;

  const formButton = { variant: "text" as const };

  return (
    <main>
      <PageHeader
        title="Assets"
        description="Equipment and other long-lived items you track by name — separate from stock on hand. Registering here records custody and references; it does not move inventory or post to the ledger."
      />
      <ContentSection title="Register">
        <DataTable
          title="Shared assets"
          description="Items your organisation owns or is responsible for at each node. Optional links point at a posted cost journal or an evidence object key — they do not upload files or change finance by themselves."
          className="mt-0"
          result={assetsDisplay}
          columns={assetColumns}
          empty="No assets are registered at your scopes yet. Use Register asset when you have asset.register at the node where the item belongs."
          create={
            canRegister
              ? {
                  ...formButton,
                  label: "Register asset",
                  form: (
                    <ApiForm
                      title="Register asset"
                      description="You become the recorded asset owner for this entry. Pick the organisational node where the asset is held or managed."
                      endpoint="/api/bomi/business-control/assets"
                      nodes={nodes}
                      fields={[
                        {
                          name: "name",
                          label: "Asset name",
                          required: true,
                          placeholder: "e.g. Commercial mixer — main kitchen",
                          help: "A clear label people will recognise in lists and audits.",
                        },
                        {
                          name: "costJournalId",
                          label: "Cost journal (optional)",
                          type: "entity",
                          entityOptions: journalOpts,
                          help: "Link to an already posted finance journal if capital cost was booked separately. Registration does not create or post a journal.",
                        },
                        {
                          name: "evidenceObjectId",
                          label: "Supporting evidence (optional)",
                          type: "entity",
                          entityOptions: evidenceOpts,
                          help: "Reference an evidence object key when a warranty, invoice scan, or photo is stored in Evidence. This is metadata only — not proof the file exists.",
                        },
                      ]}
                      submitLabel="Register asset"
                    />
                  ),
                }
              : undefined
          }
        />
      </ContentSection>
      {canRead && !canRegister ? (
        <WriteAccessCallout>
          You can view the asset register when asset.read is granted. To add assets, ask an
          administrator for <span className="font-medium text-[var(--bomi-ink)]">asset.register</span>{" "}
          at the right node in{" "}
          <Link href="/management/access" className="font-medium text-[var(--bomi-copper)]">
            Access & permissions
          </Link>
          .
        </WriteAccessCallout>
      ) : null}
    </main>
  );
}
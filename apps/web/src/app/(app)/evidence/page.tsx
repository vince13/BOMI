import { apiGet } from "../../../lib/api.server";
import { listNodes } from "../../../lib/organisation.server";
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { enrichEvidenceRows, scopeLabelMap } from "../../../lib/evidence-display";
import { ContentSection } from "../../../components/ContentSection";
import { DataTable } from "../../../components/DataTable";
import { EvidenceUploadSection } from "../../../components/EvidenceUploadSection";
import { EvidenceRecordList } from "../../../components/EvidenceRecordList";
import { PageHeader } from "../../../components/PageHeader";
import { RecordPanel } from "../../../components/RecordPanel";
import { SurfaceCard } from "../../../components/SurfaceCard";
import { Unavailable } from "../../../components/DataPanel";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

export default async function EvidenceWorkspace() {
  const [evidence, audit, capabilities, nodes, members] = await Promise.all([
    apiGet<JsonRecord[]>("/api/v1/evidence/objects"),
    apiGet<JsonRecord[]>("/api/v1/audit/events"),
    apiGet<{ r2Configured?: boolean; uploadSupported?: boolean }>("/api/v1/evidence/capabilities"),
    listNodes(),
    apiGet<JsonRecord[]>("/api/v1/workforce/members"),
  ]);
  const actorLabels = members.ok ? labelMap(members.data, "id", ["legal_name", "name"]) : new Map();
  const scopeLabels = scopeLabelMap(nodes);
  const evidenceRows = evidence.ok ? enrichEvidenceRows(evidence.data, scopeLabels) : [];
  const auditDisplay = audit.ok
    ? enrichRowLabels(audit.data, [
        {
          sourceKey: "actor_user_account_id",
          targetKey: "actor_label",
          lookup: actorLabels,
        },
      ])
    : [];

  const downloadReady = capabilities.ok && Boolean(capabilities.data.r2Configured);
  const uploadReady = capabilities.ok && capabilities.data.uploadSupported;

  return (
    <main>
      <PageHeader
        title="Evidence and audit"
        description="Registered originals in your authorised scopes. Downloads use short-lived private URLs — never public ACLs."
      />
      <ContentSection title="Evidence library">
        <SurfaceCard as="div">
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            {downloadReady
              ? "Use Download original for a presigned GET. If a link expires, try again for a fresh URL."
              : "Byte download needs R2 on the API service. Metadata below may still be visible."}
          </p>
          {!evidence.ok ? (
            <div className="mt-4">
              <Unavailable result={evidence} />
            </div>
          ) : (
            <div className="mt-4">
              <EvidenceRecordList
                rows={evidenceRows}
                downloadEnabled={downloadReady}
                storageMessage={
                  downloadReady
                    ? undefined
                    : "R2 is not configured on BOMI_API_URL. Upload and download bytes are disabled."
                }
              />
            </div>
          )}
        </SurfaceCard>
      </ContentSection>
      <RecordPanel title="Upload evidence" className="mt-10">
        <p className="-mt-2 mb-4 text-sm text-[var(--bomi-text-muted)]">
          {uploadReady
            ? "Files go to private storage; metadata is registered after a successful PUT."
            : "Upload is unavailable until R2 credentials are configured on the API."}
        </p>
        <EvidenceUploadSection nodes={nodes} />
      </RecordPanel>
      <ContentSection title="Audit trail" className="mt-10">
        <DataTable
          title="Audit history"
          className="mt-0"
          result={audit.ok ? { ok: true as const, data: auditDisplay } : audit}
          columns={[
            { key: "occurred_at", label: "When" },
            { key: "actor_label", label: "Actor" },
            { key: "action", label: "Action" },
            { key: "object_type", label: "Object" },
          ]}
          empty="No audit events visible; audit.read may be required."
        />
      </ContentSection>
    </main>
  );
}
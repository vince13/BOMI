import { apiGet } from "../../../lib/api.server";
import { listNodes } from "../../../lib/organisation.server";
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { enrichEvidenceRows, scopeLabelMap } from "../../../lib/evidence-display";
import { DataPanel } from "../../../components/DataPanel";
import { EvidenceUploadSection } from "../../../components/EvidenceUploadSection";
import { EvidenceRecordList } from "../../../components/EvidenceRecordList";
import { PageHeader } from "../../../components/PageHeader";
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
        description="Browse registered originals in your authorised business scopes. Downloads use private presigned URLs — never public object ACLs or client-side storage credentials."
      />
      <section className="mt-6 rounded-xl border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4">
        <h2 className="text-lg font-semibold">Evidence library</h2>
        <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
          {downloadReady
            ? "Select Download original for a short-lived GET to private object storage. If a link expires, use Try again to mint a fresh intent."
            : "Metadata is listed below. Byte download requires R2 configuration on the API service (server-only credentials)."}
        </p>
        {!evidence.ok ? (
          <div className="mt-4">
            <Unavailable result={evidence} />
          </div>
        ) : (
          <EvidenceRecordList
            rows={evidenceRows}
            downloadEnabled={downloadReady}
            storageMessage={
              downloadReady
                ? undefined
                : "R2 is not configured on BOMI_API_URL. Upload and download bytes are disabled; metadata may still be visible."
            }
          />
        )}
      </section>
      <section className="mt-6 rounded-xl border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4">
        <h2 className="text-lg font-semibold">Upload evidence</h2>
        <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
          {uploadReady
            ? "Files upload directly to private object storage; this app registers metadata after a successful PUT."
            : "Byte upload is unavailable until R2 credentials are configured on the API service."}
        </p>
        <div className="mt-4">
          <EvidenceUploadSection nodes={nodes} />
        </div>
      </section>
      <DataPanel
        title="Audit history"
        result={audit.ok ? { ok: true as const, data: auditDisplay } : audit}
        columns={["occurred_at", "actor_label", "action", "object_type"]}
        empty="No audit event is visible; audit.read may be required."
      />
    </main>
  );
}
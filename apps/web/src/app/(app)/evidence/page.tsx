import { apiGet } from "../../../lib/api.server";
import { listNodes } from "../../../lib/organisation.server";
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { DataPanel } from "../../../components/DataPanel";
import { EvidenceUploadSection } from "../../../components/EvidenceUploadSection";
import { PageHeader } from "../../../components/PageHeader";
import { AnnotationViewer } from "../../../components/AnnotationViewer";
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
  const evidenceRows = evidence.ok
    ? evidence.data.map((row) => {
        const key = String(row.object_key ?? "");
        const leaf = key.includes("/") ? key.split("/").pop() : key;
        return { ...row, file_label: leaf || key };
      })
    : [];
  const auditDisplay = audit.ok
    ? enrichRowLabels(audit.data, [
        {
          sourceKey: "actor_user_account_id",
          targetKey: "actor_label",
          lookup: actorLabels,
        },
      ])
    : [];

  const uploadReady = capabilities.ok && capabilities.data.uploadSupported;

  return (
    <main>
      <PageHeader
        title="Evidence and audit"
        description="Capture supporting files with tenant-scoped storage when R2 is configured. Metadata alone is not proof that bytes exist until upload and registration succeed."
      />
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
        title="Evidence metadata"
        result={evidence.ok ? { ok: true as const, data: evidenceRows } : evidence}
        columns={[
          "created_at",
          "file_label",
          "content_type",
          "byte_size",
          "checksum_sha256",
          "scope_type",
        ]}
        empty="No evidence metadata is visible."
      />
      <DataPanel
        title="Audit history"
        result={audit.ok ? { ok: true as const, data: auditDisplay } : audit}
        columns={["occurred_at", "actor_label", "action", "object_type"]}
        empty="No audit event is visible; audit.read may be required."
      />
      <AnnotationViewer />
    </main>
  );
}
import { apiGet } from "../../../lib/api.server";
import { DataPanel } from "../../../components/DataPanel";
import { PageHeader } from "../../../components/PageHeader";
import { AnnotationViewer } from "../../../components/AnnotationViewer";
import type { JsonRecord } from "../../../lib/records";
export const dynamic = "force-dynamic";
export default async function EvidenceWorkspace() {
  const [evidence, audit] = await Promise.all([
    apiGet<JsonRecord[]>("/api/v1/evidence/objects"),
    apiGet<JsonRecord[]>("/api/v1/audit/events"),
  ]);
  return (
    <main>
      <PageHeader
        title="Evidence and audit"
        description="Available original metadata and audit history. Originals are immutable; annotations are separate. Metadata is not proof that bytes exist, event occurred, or live R2 verification completed."
      />
      <DataPanel
        title="Evidence metadata"
        result={evidence}
        columns={[
          "created_at",
          "storage_provider",
          "bucket",
          "object_key",
          "checksum_sha256",
          "byte_size",
          "content_type",
          "scope_type",
          "scope_id",
        ]}
        empty="No evidence metadata is visible."
      />
      <DataPanel
        title="Audit history"
        result={audit}
        columns={["occurred_at", "actor_user_account_id", "action", "object_type", "object_id"]}
        empty="No audit event is visible; audit.read may be required."
      />
      <AnnotationViewer />
      <section className="mt-6 rounded border border-amber-300 p-4 text-sm">
        <strong>Capability boundary</strong>
        <p className="mt-1">
          No live R2 upload/download, byte checksum round-trip, full evidence-review/assurance, or
          completed evidence history is claimed. Permission failures are unavailable, not empty. No
          evidence metadata is fabricated.
        </p>
      </section>
    </main>
  );
}

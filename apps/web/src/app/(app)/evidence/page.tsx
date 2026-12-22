import { apiGet } from "../../../lib/api.server";
import { can, listNodes, listPermissions } from "../../../lib/organisation.server";
import { actorLabel } from "../../../lib/access-grants";
import { buildUserLabelMap, buildUserEmailMap } from "../../../lib/access-admin.server";
import { enrichEvidenceRows, scopeLabelMap } from "../../../lib/evidence-display";
import { ContentSection } from "../../../components/ContentSection";
import { AuditHistoryTable } from "../../../components/evidence/AuditHistoryTable";
import { formatAuditScopeLabel } from "../../../lib/audit-display";
import { EvidenceUploadSection } from "../../../components/EvidenceUploadSection";
import { EvidenceRecordList } from "../../../components/EvidenceRecordList";
import { PageHeader } from "../../../components/PageHeader";
import { RecordPanel } from "../../../components/RecordPanel";
import { SurfaceCard } from "../../../components/SurfaceCard";
import { Unavailable } from "../../../components/DataPanel";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

export default async function EvidenceWorkspace() {
  const [evidence, audit, capabilities, nodes, directory, members, permissions] = await Promise.all([
    apiGet<JsonRecord[]>("/api/v1/evidence/objects"),
    apiGet<JsonRecord[]>("/api/v1/audit/events"),
    apiGet<{ r2Configured?: boolean; uploadSupported?: boolean }>("/api/v1/evidence/capabilities"),
    listNodes(),
    apiGet<JsonRecord[]>("/api/v1/organisation/directory/user-accounts"),
    apiGet<JsonRecord[]>("/api/v1/workforce/members"),
    listPermissions(),
  ]);
  const p = permissions.ok ? permissions.data : [];
  const captureNodes = nodes.filter((node) => can(p, "evidence.capture", node));
  const userLabels = directory.ok ? buildUserLabelMap(directory.data) : new Map<string, string>();
  const userEmails = directory.ok ? buildUserEmailMap(directory.data) : new Map<string, string>();
  if (members.ok) {
    for (const row of members.data) {
      const accountId = String(row.user_account_id ?? "");
      const name = String(row.legal_name ?? "").trim();
      if (accountId && name) userLabels.set(accountId, name);
    }
  }
  const scopeLabels = scopeLabelMap(nodes);
  const evidenceRows = evidence.ok ? enrichEvidenceRows(evidence.data, scopeLabels) : [];
  const scopeOptions = nodes.map((node) => ({ id: node.id, label: `${node.name} (${node.scopeType})` }));
  const auditDisplay = audit.ok
    ? audit.data.map((row) => {
        const actorId = String(row.actor_user_account_id ?? "");
        const { scopeId } = (() => {
          const payload = row.payload;
          if (typeof payload === "object" && payload !== null && "scopeId" in payload) {
            return { scopeId: String((payload as { scopeId?: string }).scopeId ?? "") };
          }
          return { scopeId: "" };
        })();
        return {
          ...row,
          actor_label: actorLabel(actorId, userLabels),
          actor_email: userEmails.get(actorId) ?? null,
          scope_label: formatAuditScopeLabel(row.payload, scopeLabels),
          scope_id: scopeId,
        };
      })
    : [];

  const downloadReady = capabilities.ok && Boolean(capabilities.data.r2Configured);
  const uploadReady =
    capabilities.ok && capabilities.data.uploadSupported && captureNodes.length > 0;

  return (
    <main>
      <PageHeader
        title="Evidence and audit"
        description="Registered originals in your authorised scopes. Downloads use short-lived private URLs – never public ACLs."
        actions={
          <a
            href="#record-panel"
            className="bomi-btn-secondary bomi-focus-ring"
            data-testid="evidence-upload-jump"
          >
            Upload evidence
          </a>
        }
      />
      <ContentSection title="Evidence library">
        <SurfaceCard as="div">
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            {downloadReady
              ? "Use Download original for a presigned GET. If a link expires, try again for a fresh URL."
              : "Byte download needs R2 on the API service. Metadata below may still be visible."}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            Visibility needs <code>evidence.read</code> at the object&apos;s exact node. Uploading
            needs <code>evidence.capture</code> at that node. Neither is inherited from a parent
            business.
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
            ? "Files go to private storage; metadata is registered after a successful PUT. Choose the exact node."
            : capabilities.ok && !capabilities.data.uploadSupported
              ? "Upload is unavailable until R2 credentials are configured on the API."
              : "You do not hold evidence.capture at a visible node. Ask an administrator to grant it at the business, branch, or location where evidence is captured."}
        </p>
        {captureNodes.length > 0 ? (
          <EvidenceUploadSection nodes={captureNodes} />
        ) : (
          <div className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 text-sm text-[var(--bomi-text-muted)]">
            No capture scope is available. In Access &amp; permissions, grant{" "}
            <code>evidence.capture</code> to this account at the exact node where files are
            collected. Grant <code>evidence.read</code> as well so the uploaded file appears in the
            library.
          </div>
        )}
      </RecordPanel>
      <ContentSection title="Audit trail" className="mt-10">
        {audit.ok ? (
          <AuditHistoryTable
            result={{ ok: true, data: auditDisplay }}
            scopeOptions={scopeOptions}
          />
        ) : (
          <Unavailable result={audit} />
        )}
      </ContentSection>
    </main>
  );
}

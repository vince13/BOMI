import Link from "next/link";
import { notFound } from "next/navigation";
import { apiGet } from "../../../../lib/api.server";
import { listNodes, listPermissions } from "../../../../lib/organisation.server";
import { enrichRowLabels, labelMap } from "../../../../lib/display-rows";
import {
  evidenceDownloadFileName,
  evidenceFileLabel,
  scopeLabelMap,
} from "../../../../lib/evidence-display";
import { DataPanel } from "../../../../components/DataPanel";
import { EvidenceAnnotationForm } from "../../../../components/EvidenceAnnotationForm";
import { EvidenceDownloadButton } from "../../../../components/EvidenceDownloadButton";
import { PageHeader } from "../../../../components/PageHeader";
import type { JsonRecord } from "../../../../lib/records";

export const dynamic = "force-dynamic";

export default async function EvidenceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [object, annotations, formLinks, capabilities, nodes, members, permissions] =
    await Promise.all([
    apiGet<JsonRecord>(`/api/v1/evidence/objects/${id}`),
    apiGet<JsonRecord[]>(`/api/v1/evidence/objects/${id}/annotations`),
    apiGet<JsonRecord[]>(`/api/v1/evidence/objects/${id}/form-links`),
    apiGet<{ r2Configured?: boolean; uploadSupported?: boolean }>("/api/v1/evidence/capabilities"),
    listNodes(),
    apiGet<JsonRecord[]>("/api/v1/workforce/members"),
    listPermissions(),
  ]);

  if (!object.ok) {
    if (object.status === 403 || object.status === 401) notFound();
    return (
      <main>
        <PageHeader title="Evidence detail" description="Original metadata and secure download." />
        <p className="mt-4 text-sm text-red-900" role="alert">
          {object.message} ({object.code})
        </p>
        <Link href="/evidence" className="mt-4 inline-block text-sm underline">
          Back to evidence library
        </Link>
      </main>
    );
  }

  const row = object.data;
  const scopeLabels = scopeLabelMap(nodes);
  const scopeType = String(row.scope_type ?? "");
  const scopeId = String(row.scope_id ?? "");
  const scopeLabel = scopeLabels.get(`${scopeType}:${scopeId}`) ?? scopeType;
  const fileLabel = evidenceFileLabel(String(row.object_key ?? ""));
  const downloadName = evidenceDownloadFileName(row);
  const r2Ready = capabilities.ok && Boolean(capabilities.data.r2Configured);
  const p = permissions.ok ? permissions.data : [];
  const canAnnotate = p.some(
    (permission) =>
      permission.code === "evidence.annotate" &&
      permission.scope_type === scopeType &&
      (permission.scope_id ?? null) === (row.scope_id ?? null),
  );
  const actorLabels = members.ok
    ? labelMap(members.data, "user_account_id", ["legal_name", "name"])
    : new Map();
  const annotationsDisplay = annotations.ok
    ? enrichRowLabels(annotations.data, [
        {
          sourceKey: "created_by",
          targetKey: "author_label",
          lookup: actorLabels,
        },
      ])
    : [];

  return (
    <main>
      <PageHeader
        title={fileLabel}
        description="Registered evidence metadata. Download uses a short-lived presigned URL; bytes are never served from this application host."
      />
      <p className="text-sm">
        <Link href="/evidence" className="underline">
          Back to evidence library
        </Link>
      </p>

      <section className="mt-6 rounded-xl border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4">
        <h2 className="text-lg font-semibold">Original file</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Business scope</dt>
            <dd>{scopeLabel}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Content type</dt>
            <dd>{String(row.content_type ?? "–")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Byte size</dt>
            <dd>{row.byte_size != null ? `${row.byte_size}` : "–"}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">SHA-256</dt>
            <dd className="break-all font-mono text-xs">{String(row.checksum_sha256 ?? "–")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Registered</dt>
            <dd>{String(row.created_at ?? "–")}</dd>
          </div>
          <div>
            <dt className="text-[var(--bomi-text-muted)]">Storage</dt>
            <dd>
              {String(row.storage_provider ?? "–")} / {String(row.bucket ?? "private bucket")}
            </dd>
          </div>
        </dl>
        <EvidenceDownloadButton
          evidenceId={id}
          fileName={downloadName}
          disabled={!r2Ready}
          disabledReason={
            r2Ready ? undefined : "Private R2 credentials are not configured on the API service."
          }
        />
      </section>

      <section className="mt-6 rounded-xl border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4">
        <h2 className="text-lg font-semibold">Linked forms</h2>
        <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
          When this file supports a filled form (for example a market receipt on a daily expense), the
          link is recorded here.
        </p>
        {formLinks.ok && formLinks.data.length > 0 ? (
          <ul className="mt-3 space-y-2 text-sm">
            {formLinks.data.map((link) => (
              <li key={String(link.id)}>
                <Link
                  href={`/forms/${String(link.instance_id)}`}
                  className="font-semibold text-[var(--bomi-copper)]"
                >
                  {String(link.template_code ?? "Form").replaceAll("_", " ")}
                </Link>
                <span className="text-[var(--bomi-text-muted)]">
                  {" "}
                  · {String(link.form_status ?? "").replaceAll("_", " ")} · {String(link.kind ?? "")}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-[var(--bomi-text-muted)]">
            Not linked to a form yet. Attach from the form&apos;s supporting evidence section, or link
            after upload from{" "}
            <Link href="/evidence" className="underline">
              Evidence and audit
            </Link>
            .
          </p>
        )}
      </section>

      <DataPanel
        title="Annotations"
        result={annotations.ok ? { ok: true as const, data: annotationsDisplay } : annotations}
        columns={["created_at", "author_label", "note"]}
        empty="No annotations are recorded for this original."
      />
      {canAnnotate ? (
        <EvidenceAnnotationForm evidenceId={id} />
      ) : (
        <p className="mt-4 text-sm text-[var(--bomi-text-muted)]">
          Adding a note needs <code>evidence.annotate</code> at this exact node. Reading the
          original needs <code>evidence.read</code>.
        </p>
      )}
    </main>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { NodeChoice } from "../../lib/organisation.server";
import { evidenceFileLabel } from "../../lib/evidence-display";
import { EvidenceUploadField } from "../EvidenceUploadField";

type Attachment = {
  id: string;
  evidence_object_id: string;
  kind: string;
  created_at: string;
  object_key: string | null;
  content_type: string | null;
};

async function attachEvidence(formId: string, evidenceObjectId: string) {
  const response = await fetch(`/api/bomi/forms/${formId}/attachments`, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "x-bomi-request": "1",
    },
    body: JSON.stringify({ evidenceObjectId, kind: "supporting" }),
  });
  const payload = (await response.json().catch(() => null)) as { message?: string } | null;
  if (!response.ok) {
    throw new Error(payload?.message ?? "The receipt could not be linked to this form.");
  }
}

export function FormEvidenceSection({
  formId,
  formStatus,
  captureNodes,
  attachments,
  canAttach,
}: {
  formId: string;
  formStatus: string;
  captureNodes: readonly NodeChoice[];
  attachments: readonly Attachment[];
  canAttach: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const voided = formStatus === "void";

  async function onRegistered(evidenceObjectId: string) {
    setError("");
    try {
      await attachEvidence(formId, evidenceObjectId);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The receipt could not be linked to this form.");
    }
  }

  return (
    <section className="mt-8 space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--bomi-ink)]">Supporting evidence</h2>
        <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
          Attach receipts, photos, or scans to this form so reviewers see the same supporting file as
          the line items and totals on the document.
        </p>
      </div>
      {attachments.length === 0 ? (
        <p className="text-sm text-[var(--bomi-text-muted)]">No files are linked to this form yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--bomi-border)] rounded-lg border border-[var(--bomi-border)]">
          {attachments.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
              <div>
                <Link
                  href={`/evidence/${row.evidence_object_id}`}
                  className="font-semibold text-[var(--bomi-copper)]"
                >
                  {evidenceFileLabel(String(row.object_key ?? "evidence"))}
                </Link>
                <p className="text-xs text-[var(--bomi-text-muted)]">
                  {row.kind} · {row.content_type ?? "unknown type"}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {canAttach && !voided && captureNodes.length > 0 ? (
        <div className="rounded-lg border border-[var(--bomi-border)] p-3">
          <p className="mb-3 text-sm font-medium">Upload and link a receipt or photo</p>
          <EvidenceUploadField nodes={captureNodes} onRegistered={onRegistered} />
          {error ? <p className="mt-2 text-xs text-red-800">{error}</p> : null}
        </div>
      ) : voided ? (
        <p className="text-sm text-[var(--bomi-text-muted)]">Void forms cannot accept new evidence.</p>
      ) : !canAttach ? (
        <p className="text-sm text-[var(--bomi-text-muted)]">
          You need <code>evidence.capture</code> at this form&apos;s scope to upload and link files
          here. You can still upload from{" "}
          <Link href="/evidence" className="underline">
            Evidence and audit
          </Link>{" "}
          if an administrator links them later.
        </p>
      ) : null}
    </section>
  );
}
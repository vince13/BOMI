"use client";

import Link from "next/link";
import type { JsonRecord } from "../lib/records";
import { EvidenceDownloadButton } from "./EvidenceDownloadButton";
import { evidenceDownloadFileName } from "../lib/evidence-display";

export function EvidenceRecordList({
  rows,
  downloadEnabled,
  storageMessage,
}: {
  rows: readonly JsonRecord[];
  downloadEnabled: boolean;
  storageMessage?: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="mt-3 text-sm text-[var(--bomi-text-muted)]" data-testid="empty-state">
        No evidence metadata is visible to this actor at the current scopes.
      </p>
    );
  }

  return (
    <ul className="mt-4 divide-y divide-[var(--bomi-border)]" data-testid="evidence-record-list">
      {rows.map((row) => {
        const id = String(row.id);
        const fileName = evidenceDownloadFileName(row);
        return (
          <li key={id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-[var(--bomi-ink)]">{String(row.file_label ?? fileName)}</p>
              <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-[var(--bomi-text-muted)] sm:grid-cols-3">
                <div>
                  <dt className="sr-only">Scope</dt>
                  <dd>{String(row.scope_label ?? row.scope_type ?? "—")}</dd>
                </div>
                <div>
                  <dt className="sr-only">Type</dt>
                  <dd>{String(row.content_type ?? "—")}</dd>
                </div>
                <div>
                  <dt className="sr-only">Size</dt>
                  <dd>{row.byte_size != null ? `${row.byte_size} bytes` : "—"}</dd>
                </div>
                <div className="col-span-2 sm:col-span-3">
                  <dt className="sr-only">Checksum</dt>
                  <dd className="truncate font-mono">{String(row.checksum_sha256 ?? "—")}</dd>
                </div>
              </dl>
              <Link
                href={`/evidence/${id}`}
                className="mt-2 inline-block text-sm underline"
                data-testid={`evidence-detail-link-${id}`}
              >
                View details and annotations
              </Link>
            </div>
            <div className="shrink-0">
              <EvidenceDownloadButton
                evidenceId={id}
                fileName={fileName}
                compact
                disabled={!downloadEnabled}
                disabledReason={
                  downloadEnabled
                    ? undefined
                    : (storageMessage ??
                      "Downloads require private R2 configuration on the API service.")
                }
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
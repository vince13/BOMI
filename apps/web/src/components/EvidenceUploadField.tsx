"use client";

import { useEffect, useRef, useState } from "react";
import type { NodeChoice } from "../lib/organisation.server";
import { useToast } from "./ToastProvider";

const MAX_BYTES = 25 * 1024 * 1024;
const ACCEPT = "image/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt";

async function sha256Base64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  return btoa(String.fromCharCode(...new Uint8Array(hash)));
}

interface QueueItem {
  name: string;
  size: number;
  state: "queued" | "uploading" | "done" | "failed";
}

function sizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function EvidenceUploadField({
  nodes,
  onRegistered,
}: {
  nodes: readonly NodeChoice[];
  onRegistered: (evidenceObjectId: string) => void;
}) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [scopeType, setScopeType] = useState(nodes[0]?.scopeType ?? "business");
  const [scopeId, setScopeId] = useState(nodes[0]?.id ?? "");
  const [loading, setLoading] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [dragging, setDragging] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);

  useEffect(() => {
    void fetch("/api/bomi/evidence/capabilities", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((body: { r2Configured?: boolean }) => setConfigured(Boolean(body.r2Configured)))
      .catch(() => setConfigured(false));
  }, []);

  const scoped = nodes.filter((node) => node.scopeType === scopeType);

  function updateQueue(index: number, patch: Partial<QueueItem>) {
    setQueue((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
  }

  async function uploadOne(file: File): Promise<string> {
    const checksumSha256 = await sha256Base64(file);
    const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 200) || "upload.bin";
    const intentRes = await fetch("/api/bomi/evidence/upload-intents", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      body: JSON.stringify({
        scopeType,
        scopeId,
        fileName: safeName,
        contentType: file.type || "application/octet-stream",
        byteSize: file.size,
        checksumSha256,
      }),
    });
    const intentBody = (await intentRes.json()) as Record<string, unknown> & { message?: string };
    if (!intentRes.ok) {
      throw new Error(intentBody.message ?? "Upload could not start.");
    }
    const put = await fetch(String(intentBody.uploadUrl), {
      method: "PUT",
      headers: intentBody.headers as Record<string, string>,
      body: file,
    });
    if (!put.ok) {
      throw new Error("Storage refused the file bytes.");
    }
    const registerRes = await fetch("/api/bomi/evidence/objects", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      body: JSON.stringify({
        storageProvider: "cloudflare_r2",
        bucket: intentBody.bucket,
        objectKey: intentBody.objectKey,
        checksumSha256,
        byteSize: file.size,
        contentType: file.type || "application/octet-stream",
        scopeType,
        scopeId,
      }),
    });
    const regBody = (await registerRes.json()) as { id?: string; message?: string };
    if (!registerRes.ok || !regBody.id) {
      throw new Error(regBody.message ?? "Metadata registration failed.");
    }
    return regBody.id;
  }

  async function uploadFiles(files: File[]) {
    if (files.length === 0 || !scopeId) return;
    setQueue(
      files.map((file) => ({
        name: file.name,
        size: file.size,
        state: "queued" as const,
      })),
    );
    setLoading(true);
    let uploaded = 0;
    try {
      for (const [index, file] of files.entries()) {
        if (file.size > MAX_BYTES) {
          updateQueue(index, { state: "failed" });
          toast.error(`${file.name} is larger than 25 MB.`);
          continue;
        }
        updateQueue(index, { state: "uploading" });
        try {
          const id = await uploadOne(file);
          updateQueue(index, { state: "done" });
          uploaded += 1;
          onRegistered(id);
        } catch (error) {
          updateQueue(index, { state: "failed" });
          toast.error(
            `${file.name}: ${error instanceof Error ? error.message : "Upload failed."}`,
          );
        }
      }
      if (uploaded > 0) {
        toast.success(
          `${uploaded} evidence file${uploaded === 1 ? "" : "s"} uploaded and registered.`,
        );
      }
    } finally {
      setLoading(false);
    }
  }

  if (configured === false) {
    return (
      <p className="text-sm text-[var(--bomi-text-muted)]" role="status">
        File upload requires R2 configuration on the API. You can still link existing evidence
        metadata where a picker is shown.
      </p>
    );
  }

  return (
    <div className="space-y-4 rounded-lg border border-[var(--bomi-border)] p-3">
      <div>
        <p className="text-sm font-medium">Upload evidence file</p>
        <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
          Images, PDF, Word, Excel, CSV or text. Up to 25 MB per file. The browser hashes each file;
          BOMI stores a private object key and checksum, never a public URL.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          Scope type
          <select
            className="mt-1 w-full rounded-md border px-2 py-2"
            value={scopeType}
            onChange={(e) => {
              const next = e.target.value as typeof scopeType;
              setScopeType(next);
              setScopeId(nodes.find((n) => n.scopeType === next)?.id ?? "");
            }}
          >
            {[...new Set(nodes.map((n) => n.scopeType))].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Scope
          <select
            className="mt-1 w-full rounded-md border px-2 py-2"
            value={scopeId}
            onChange={(e) => setScopeId(e.target.value)}
          >
            {scoped.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void uploadFiles(Array.from(event.dataTransfer.files));
        }}
        className={`rounded-[var(--bomi-radius-md)] border-2 border-dashed p-5 text-center transition-colors ${
          dragging
            ? "border-[var(--bomi-copper)] bg-[var(--bomi-accent-soft)]"
            : "border-[var(--bomi-border)] bg-[var(--bomi-surface)]"
        }`}
      >
        <p className="text-sm font-medium">Drag files here, or choose files</p>
        <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
          Uploads go to the selected scope only.
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          disabled={loading || !scopeId}
          onChange={(event) => {
            void uploadFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={loading || !scopeId}
          className="bomi-btn-secondary bomi-focus-ring mt-3 disabled:opacity-50"
        >
          {loading ? "Uploading…" : "Choose files"}
        </button>
        {!scopeId ? (
          <p className="mt-2 text-xs text-[var(--bomi-warn)]">
            Choose a scope before selecting files.
          </p>
        ) : null}
      </div>

      {queue.length > 0 ? (
        <ul className="divide-y divide-[var(--bomi-border)] rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)]">
          {queue.map((item, index) => (
            <li key={`${item.name}:${index}`} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="min-w-0 truncate">{item.name}</span>
              <span className="shrink-0 text-xs text-[var(--bomi-text-muted)]">
                {sizeLabel(item.size)} ·{" "}
                {item.state === "done"
                  ? "Uploaded"
                  : item.state === "failed"
                    ? "Failed"
                    : item.state === "uploading"
                      ? "Uploading…"
                      : "Queued"}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

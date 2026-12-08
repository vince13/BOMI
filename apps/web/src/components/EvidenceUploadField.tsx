"use client";

import { useEffect, useState } from "react";
import type { NodeChoice } from "../lib/organisation.server";
import { useToast } from "./ToastProvider";

async function sha256Base64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  return btoa(String.fromCharCode(...new Uint8Array(hash)));
}

export function EvidenceUploadField({
  nodes,
  onRegistered,
}: {
  nodes: readonly NodeChoice[];
  onRegistered: (evidenceObjectId: string) => void;
}) {
  const toast = useToast();
  const [scopeType, setScopeType] = useState(nodes[0]?.scopeType ?? "business");
  const [scopeId, setScopeId] = useState(nodes[0]?.id ?? "");
  const [loading, setLoading] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    void fetch("/api/bomi/evidence/capabilities", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((body: { r2Configured?: boolean }) => setConfigured(Boolean(body.r2Configured)))
      .catch(() => setConfigured(false));
  }, []);

  const scoped = nodes.filter((node) => node.scopeType === scopeType);

  async function upload(file: File) {
    setLoading(true);
    try {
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
      toast.success("Evidence file uploaded and registered.");
      onRegistered(regBody.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setLoading(false);
    }
  }

  if (configured === false) {
    return (
      <p className="text-sm text-[var(--bomi-text-muted)]" role="status">
        File upload requires R2 configuration on the API. You can still link existing evidence metadata
        where a picker is shown.
      </p>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-[var(--bomi-border)] p-3">
      <p className="text-sm font-medium">Upload evidence file</p>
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
      <label className="block text-sm">
        File
        <input
          type="file"
          className="mt-1 block w-full text-sm"
          disabled={loading || !scopeId}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = "";
          }}
        />
      </label>
      {loading ? <p className="text-sm text-[var(--bomi-text-muted)]">Uploading…</p> : null}
    </div>
  );
}
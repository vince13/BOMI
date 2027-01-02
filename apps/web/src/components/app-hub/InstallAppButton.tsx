"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

export function InstallAppButton({
  appKey,
  businessId,
  disabled = false,
}: {
  appKey: string;
  businessId: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function install() {
    if (busy || disabled) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/bomi/apps/installations", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ businessId, appKey }),
      });
      const body = (await response.json().catch(() => null)) as
        | { id?: string; message?: string }
        | null;
      if (!response.ok || !body?.id) {
        setError(body?.message ?? "The application could not be installed.");
        return;
      }
      toast.success("Application installed. Configure and activate it when ready.");
      router.push(`/apps/${body.id}`);
      router.refresh();
    } catch {
      setError("The application could not be installed. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void install()}
        disabled={busy || disabled}
        className="bs-btn bs-btn-primary disabled:opacity-50"
      >
        {busy ? "Installing…" : "Install application"}
      </button>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

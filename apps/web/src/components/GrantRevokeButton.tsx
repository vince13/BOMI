"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "./ToastProvider";

export function GrantRevokeButton({
  grantId,
  disabled,
  resource = "access",
}: {
  grantId: string;
  disabled?: boolean;
  resource?: "access" | "module" | "module-permission";
}) {
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function revoke() {
    if (disabled || loading) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setLoading(true);
    try {
      const base =
        resource === "module"
          ? "/api/bomi/organisation/module-access-grants"
          : resource === "module-permission"
            ? "/api/bomi/organisation/module-permission-grants"
            : "/api/bomi/organisation/access-grants";
      const response = await fetch(`${base}/${grantId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ status: "revoked" }),
        credentials: "same-origin",
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        toast.error(result.message ?? "Revoke failed.");
        return;
      }
      toast.success("Grant revoked.");
      router.refresh();
    } catch {
      toast.error("Revoke could not be completed.");
    } finally {
      setLoading(false);
      setConfirming(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {confirming ? (
        <span className="text-xs text-[var(--bomi-text-muted)]">Revoke this grant?</span>
      ) : null}
      <button
        type="button"
        className="bomi-btn-secondary bomi-focus-ring min-h-10 px-3 text-sm disabled:opacity-50"
        disabled={disabled || loading}
        onClick={() => void revoke()}
      >
        {loading ? "Revoking…" : confirming ? "Confirm revoke" : "Revoke"}
      </button>
      {confirming && !loading ? (
        <button
          type="button"
          className="bomi-focus-ring text-xs text-[var(--bomi-text-muted)] underline"
          onClick={() => setConfirming(false)}
        >
          Cancel
        </button>
      ) : null}
    </span>
  );
}
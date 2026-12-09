"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "./ToastProvider";

export function GrantRevokeButton({
  grantId,
  disabled,
}: {
  grantId: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  async function revoke() {
    if (disabled || loading) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/bomi/organisation/access-grants/${grantId}`, {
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
    }
  }

  return (
    <button
      type="button"
      className="text-sm underline disabled:opacity-50"
      disabled={disabled || loading}
      onClick={() => void revoke()}
    >
      {loading ? "Revoking…" : "Revoke"}
    </button>
  );
}
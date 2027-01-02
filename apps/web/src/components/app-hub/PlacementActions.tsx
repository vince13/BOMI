"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

type PlacementAction = "ready" | "publish" | "suspend" | "unpublish";

export function PlacementActions({
  placementId,
  status,
  canManage,
  canPublish,
}: {
  placementId: string;
  status: string;
  canManage: boolean;
  canPublish: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<PlacementAction | null>(null);
  const [error, setError] = useState("");

  async function act(action: PlacementAction) {
    if (busy) return;
    if (action === "unpublish" && status === "published") {
      const confirmed = window.confirm(
        "Unpublish this placement from the website? The application stays installed and its data is retained.",
      );
      if (!confirmed) return;
    }
    setBusy(action);
    setError("");
    try {
      const response = await fetch(`/api/bomi/apps/placements/${placementId}/${action}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({}),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The placement action could not be completed.");
        return;
      }
      toast.success(`Placement ${action === "ready" ? "marked ready" : action + "d"}.`);
      router.refresh();
    } catch {
      setError("The placement action could not be completed. No changes were saved.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {["configured", "unpublished"].includes(status) && canManage ? (
          <button
            type="button"
            className="bs-btn bs-btn-primary"
            disabled={Boolean(busy)}
            onClick={() => void act("ready")}
          >
            {busy === "ready" ? "Marking ready…" : "Mark ready for publication"}
          </button>
        ) : null}
        {["ready_for_publication", "suspended"].includes(status) && canPublish ? (
          <button
            type="button"
            className="bs-btn bs-btn-primary"
            disabled={Boolean(busy)}
            onClick={() => void act("publish")}
          >
            {busy === "publish" ? "Publishing…" : status === "suspended" ? "Resume publication" : "Publish"}
          </button>
        ) : null}
        {status === "published" && canPublish ? (
          <button
            type="button"
            className="bs-btn bs-btn-light"
            disabled={Boolean(busy)}
            onClick={() => void act("suspend")}
          >
            {busy === "suspend" ? "Suspending…" : "Suspend publication"}
          </button>
        ) : null}
        {["configured", "ready_for_publication", "published", "suspended"].includes(status) &&
        canPublish ? (
          <button
            type="button"
            className="bs-btn bs-btn-light"
            disabled={Boolean(busy)}
            onClick={() => void act("unpublish")}
          >
            {busy === "unpublish" ? "Unpublishing…" : "Unpublish"}
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

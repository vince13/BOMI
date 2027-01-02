"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

type LifecycleAction = "activate" | "suspend" | "reactivate" | "uninstall" | "upgrade";

export function InstallationActions({
  installationId,
  status,
  canManage,
  canConfigure,
  canUninstall,
  updateAvailable,
  latestVersion,
}: {
  installationId: string;
  status: string;
  canManage: boolean;
  canConfigure: boolean;
  canUninstall: boolean;
  updateAvailable: boolean;
  latestVersion: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<LifecycleAction | null>(null);
  const [error, setError] = useState("");

  async function act(action: LifecycleAction) {
    if (busy) return;
    if (action === "uninstall") {
      const confirmed = window.confirm(
        "Uninstall this application? Configuration and business data are retained, not destroyed.",
      );
      if (!confirmed) return;
    }
    if (action === "upgrade" && !latestVersion) return;
    setBusy(action);
    setError("");
    try {
      const path =
        action === "upgrade"
          ? `/api/bomi/apps/installations/${installationId}/upgrade`
          : `/api/bomi/apps/installations/${installationId}/${action}`;
      const response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(action === "upgrade" ? { version: latestVersion } : {}),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The application action could not be completed.");
        return;
      }
      toast.success(
        action === "upgrade"
          ? `Updated to version ${latestVersion}.`
          : `Application ${action === "reactivate" ? "reactivated" : action + "d"}.`,
      );
      router.refresh();
    } catch {
      setError("The application action could not be completed. No changes were saved.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {status === "configured" && canManage ? (
          <button
            type="button"
            className="bs-btn bs-btn-primary"
            disabled={Boolean(busy)}
            onClick={() => void act("activate")}
          >
            {busy === "activate" ? "Activating…" : "Activate"}
          </button>
        ) : null}
        {status === "active" && canManage ? (
          <button
            type="button"
            className="bs-btn bs-btn-light"
            disabled={Boolean(busy)}
            onClick={() => void act("suspend")}
          >
            {busy === "suspend" ? "Suspending…" : "Suspend"}
          </button>
        ) : null}
        {status === "suspended" && canManage ? (
          <button
            type="button"
            className="bs-btn bs-btn-primary"
            disabled={Boolean(busy)}
            onClick={() => void act("reactivate")}
          >
            {busy === "reactivate" ? "Reactivating…" : "Reactivate"}
          </button>
        ) : null}
        {updateAvailable && latestVersion && canConfigure && status !== "uninstalled" ? (
          <button
            type="button"
            className="bs-btn bs-btn-light"
            disabled={Boolean(busy)}
            onClick={() => void act("upgrade")}
          >
            {busy === "upgrade" ? "Updating…" : `Update to ${latestVersion}`}
          </button>
        ) : null}
        {status !== "uninstalled" && canUninstall ? (
          <button
            type="button"
            className="bs-btn bs-btn-light"
            disabled={Boolean(busy)}
            onClick={() => void act("uninstall")}
          >
            {busy === "uninstall" ? "Uninstalling…" : "Uninstall"}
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

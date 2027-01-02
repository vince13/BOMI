"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

const PLACEMENT_TYPE_OPTIONS = [
  ["dedicated_page", "Dedicated page"],
  ["page_section", "Page section"],
  ["navigation_item", "Navigation item"],
  ["embedded_component", "Embedded component"],
  ["contextual_action", "Contextual action"],
] as const;

export function CapabilityEditor({
  channelId,
  supportedPlacementTypes,
  adapterSupportedPlacementTypes,
}: {
  channelId: string;
  supportedPlacementTypes: string[];
  adapterSupportedPlacementTypes: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [selected, setSelected] = useState<string[]>(supportedPlacementTypes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const savedKey = [...supportedPlacementTypes].sort().join(",");
  const currentKey = [...selected].sort().join(",");
  const dirty = savedKey !== currentKey;
  const valid = selected.length > 0;
  const canSave = !busy && dirty && valid;

  function toggle(type: string) {
    setSelected((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type],
    );
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || busy) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/apps/channels/${channelId}/capabilities`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ supportedPlacementTypes: selected }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The channel capabilities could not be saved.");
        return;
      }
      toast.success("Channel placement capabilities updated.");
      router.refresh();
    } catch {
      setError("The channel capabilities could not be saved. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="mt-4 border-t border-[var(--bs-line)] pt-4">
      <p className="bs-label">Placement capabilities</p>
      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        {adapterSupportedPlacementTypes.map((type) => {
          const label = PLACEMENT_TYPE_OPTIONS.find(([value]) => value === type)?.[1] ?? type;
          return (
            <label key={type} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected.includes(type)}
                disabled={busy}
                onChange={() => toggle(type)}
              />
              {label}
            </label>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="bs-btn bs-btn-light disabled:opacity-50"
          disabled={!canSave}
        >
          {busy ? "Saving…" : dirty ? "Save capabilities" : "Saved"}
        </button>
        {!valid ? (
          <p className="text-xs text-[var(--bomi-danger)]">
            Keep at least one placement capability enabled.
          </p>
        ) : !dirty ? (
          <p className="text-xs text-[var(--bs-muted)]">No unsaved changes.</p>
        ) : null}
      </div>
    </form>
  );
}

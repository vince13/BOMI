"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

const PLACEMENT_TYPES = [
  ["dedicated_page", "Dedicated page"],
  ["page_section", "Page section"],
  ["navigation_item", "Navigation item"],
  ["embedded_component", "Embedded component"],
  ["contextual_action", "Contextual action"],
] as const;

export function CreatePlacementForm({
  installationId,
  channels,
}: {
  installationId: string;
  channels: ReadonlyArray<{
    id: string;
    storefrontName: string;
    supportedPlacementTypes: string[];
    status: string;
  }>;
}) {
  const router = useRouter();
  const toast = useToast();
  const activeChannels = channels.filter((channel) => channel.status === "active");
  const firstChannel = activeChannels[0];
  const firstSupportedTypes = firstChannel?.supportedPlacementTypes ?? [];
  const initialPlacementType = firstSupportedTypes.includes("dedicated_page")
    ? "dedicated_page"
    : firstSupportedTypes[0] ?? "dedicated_page";
  const [channelId, setChannelId] = useState(firstChannel?.id ?? "");
  const [placementType, setPlacementType] = useState(initialPlacementType);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectedChannel = activeChannels.find((channel) => channel.id === channelId);
  const supportedTypes = selectedChannel?.supportedPlacementTypes ?? [];
  const canSubmit =
    !busy &&
    Boolean(selectedChannel) &&
    Boolean(name.trim()) &&
    name.trim().length <= 120 &&
    supportedTypes.includes(placementType);
  const disabledReason = !canSubmit
    ? busy
      ? "Creating placement…"
      : !selectedChannel
        ? "Choose an active website channel."
        : !supportedTypes.includes(placementType)
          ? "This placement type is not enabled on the selected channel."
          : "Give the placement a name to enable creation."
    : "";

  function changeChannel(nextId: string) {
    setChannelId(nextId);
    const channel = activeChannels.find((item) => item.id === nextId);
    const nextTypes = channel?.supportedPlacementTypes ?? [];
    if (!nextTypes.includes(placementType)) {
      setPlacementType(nextTypes[0] ?? "dedicated_page");
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || busy) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/bomi/apps/placements", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          installationId,
          channelId,
          placementType,
          name: name.trim(),
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | { id?: string; message?: string }
        | null;
      if (!response.ok || !body?.id) {
        setError(body?.message ?? "The placement could not be created.");
        return;
      }
      toast.success("Draft placement created. Configure it before publication.");
      router.push(`/apps/placements/${body.id}`);
      router.refresh();
    } catch {
      setError("The placement could not be created. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  if (activeChannels.length === 0) {
    return (
      <p className="text-sm text-[var(--bs-muted)]">
        Register an active website channel under App channels before creating placements.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="placement-channel" className="bs-label">
            Website channel
          </label>
          <select
            id="placement-channel"
            className="bs-select"
            value={channelId}
            disabled={busy}
            onChange={(event) => changeChannel(event.target.value)}
          >
            {activeChannels.map((channel) => (
              <option key={channel.id} value={channel.id}>
                {channel.storefrontName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="placement-type" className="bs-label">
            Placement type
          </label>
          <select
            id="placement-type"
            className="bs-select"
            value={placementType}
            disabled={busy}
            onChange={(event) => setPlacementType(event.target.value)}
          >
            {PLACEMENT_TYPES.map(([value, label]) => (
              <option key={value} value={value} disabled={!supportedTypes.includes(value)}>
                {label}
                {supportedTypes.includes(value) ? "" : " — not enabled on channel"}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="placement-name" className="bs-label">
          Placement name
        </label>
        <input
          id="placement-name"
          type="text"
          maxLength={120}
          className="bs-input"
          placeholder="e.g. Events page"
          value={name}
          disabled={busy}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <p className="text-xs leading-relaxed text-[var(--bs-muted)]">
        A draft placement is private until you configure it, mark it ready and publish it. Use a
        dedicated page for a full events page, a page section or embedded component for home-page
        galleries, and a navigation item for a header link.
      </p>
      {error ? (
        <p role="alert" className="rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="bs-btn bs-btn-primary disabled:opacity-50"
          disabled={!canSubmit}
        >
          {busy ? "Creating…" : "Create draft placement"}
        </button>
        {disabledReason ? (
          <p className="text-xs text-[var(--bs-muted)]">{disabledReason}</p>
        ) : null}
      </div>
    </form>
  );
}

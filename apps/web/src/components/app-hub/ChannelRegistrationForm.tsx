"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

const PLACEMENT_TYPE_OPTIONS = [
  ["dedicated_page", "Dedicated page"],
  ["page_section", "Page section"],
  ["navigation_item", "Navigation item"],
  ["embedded_component", "Embedded component"],
  ["contextual_action", "Contextual action"],
] as const;

export function ChannelRegistrationForm({
  businessId,
  storefronts,
  adapters,
}: {
  businessId: string;
  storefronts: ReadonlyArray<{
    id: string;
    name: string;
    slug: string;
    primaryDomain: string | null;
    registeredChannelId: string | null;
  }>;
  adapters: ReadonlyArray<{
    code: string;
    name: string;
    description: string;
    supportedPlacementTypes: string[];
  }>;
}) {
  const router = useRouter();
  const toast = useToast();
  const availableStorefronts = useMemo(
    () => storefronts.filter((storefront) => !storefront.registeredChannelId),
    [storefronts],
  );
  const [storefrontId, setStorefrontId] = useState(availableStorefronts[0]?.id ?? "");
  const [adapterCode, setAdapterCode] = useState(adapters[0]?.code ?? "");
  const adapter = adapters.find((item) => item.code === adapterCode) ?? null;
  const [supportedTypes, setSupportedTypes] = useState<string[]>(
    adapter?.supportedPlacementTypes ?? [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectedAdapter = adapters.find((item) => item.code === adapterCode) ?? null;
  const supportedSet = new Set(selectedAdapter?.supportedPlacementTypes ?? []);
  const canSubmit =
    !busy &&
    Boolean(availableStorefronts.some((storefront) => storefront.id === storefrontId)) &&
    Boolean(selectedAdapter) &&
    supportedTypes.length > 0 &&
    supportedTypes.every((type) => supportedSet.has(type));
  const disabledReason = !canSubmit
    ? busy
      ? "Registering channel…"
      : !selectedAdapter
        ? "Choose an approved adapter."
        : supportedTypes.length === 0
          ? "Select at least one placement capability to register the channel."
          : "Choose a storefront and adapter to register the channel."
    : "";

  function selectAdapter(nextCode: string) {
    setAdapterCode(nextCode);
    const next = adapters.find((item) => item.code === nextCode);
    setSupportedTypes(next?.supportedPlacementTypes ?? []);
  }

  function toggleType(type: string) {
    setSupportedTypes((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type],
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || busy) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/bomi/apps/channels", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          businessId,
          storefrontId,
          adapterCode,
          supportedPlacementTypes: supportedTypes,
        }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The channel could not be registered.");
        return;
      }
      toast.success("Website channel registered for BOMI applications.");
      router.refresh();
    } catch {
      setError("The channel could not be registered. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  if (availableStorefronts.length === 0) {
    return (
      <p className="bs-card p-5 text-sm text-[var(--bs-muted)]">
        Every active storefront for this business is already registered as an application channel.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="bs-card grid gap-4 p-6">
      <div>
        <p className="bs-kicker">Register a website channel</p>
        <h2 className="bs-display mt-1 text-2xl">Connect an existing storefront</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
          The existing storefront keeps its commerce settings and credentials. App Hub adds channel
          identity, the approved adapter and declared placement capabilities only.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="channel-storefront" className="bs-label">
            Storefront
          </label>
          <select
            id="channel-storefront"
            className="bs-select"
            value={storefrontId}
            disabled={busy}
            onChange={(event) => setStorefrontId(event.target.value)}
          >
            {availableStorefronts.map((storefront) => (
              <option key={storefront.id} value={storefront.id}>
                {storefront.name}
                {storefront.primaryDomain ? ` — ${storefront.primaryDomain}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="channel-adapter" className="bs-label">
            Approved adapter
          </label>
          <select
            id="channel-adapter"
            className="bs-select"
            value={adapterCode}
            disabled={busy}
            onChange={(event) => selectAdapter(event.target.value)}
          >
            {adapters.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {adapter ? <p className="text-xs text-[var(--bs-muted)]">{adapter.description}</p> : null}
      <fieldset>
        <legend className="bs-label">Supported placement capabilities</legend>
        <div className="mt-1 grid gap-2 sm:grid-cols-2">
          {(adapter?.supportedPlacementTypes ?? []).map((type) => {
            const label =
              PLACEMENT_TYPE_OPTIONS.find(([value]) => value === type)?.[1] ?? type;
            return (
              <label key={type} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={supportedTypes.includes(type)}
                  disabled={busy}
                  onChange={() => toggleType(type)}
                />
                {label}
              </label>
            );
          })}
        </div>
      </fieldset>
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="bs-btn bs-btn-primary disabled:opacity-50"
          disabled={!canSubmit}
        >
          {busy ? "Registering…" : "Register channel"}
        </button>
        {disabledReason ? (
          <p className="text-xs text-[var(--bs-muted)]">{disabledReason}</p>
        ) : (
          <p className="text-xs text-[var(--bs-muted)]">
            The channel becomes available for placements immediately after registration.
          </p>
        )}
      </div>
    </form>
  );
}

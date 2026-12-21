"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import { sanitizeDiscoveredHours } from "../../../lib/storefront-website-commerce";
import { hoursAreConfirmed, savedOpeningHours } from "../../../lib/storefront-site-content";

async function latestPublicConfig(storefrontId: string, fallback: Record<string, unknown>) {
  const response = await fetch(`/api/bomi/commerce/storefronts/${encodeURIComponent(storefrontId)}`, {
    headers: { "x-bomi-request": "1" },
  });
  if (!response.ok) return fallback;
  const body = (await response.json()) as { publicConfig?: Record<string, unknown> };
  return body.publicConfig && typeof body.publicConfig === "object" ? body.publicConfig : fallback;
}

export function OpeningHoursNoteForm({
  storefrontId,
  publicConfig,
  discoveredHours,
}: {
  storefrontId: string;
  publicConfig: Record<string, unknown>;
  discoveredHours: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const stored = savedOpeningHours(publicConfig);
  const cleanDiscovered = sanitizeDiscoveredHours(discoveredHours);
  const [hours, setHours] = useState(stored || cleanDiscovered);
  const [savedHours, setSavedHours] = useState(stored);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const nextHours = hours.trim();
    if (!hoursAreConfirmed(nextHours)) {
      setBusy(false);
      setError("Enter the approved opening hours, for example 8:00am to 11:00pm.");
      return;
    }
    try {
      const currentConfig = await latestPublicConfig(storefrontId, publicConfig);
      const response = await fetch(`/api/bomi/commerce/storefronts/${encodeURIComponent(storefrontId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          publicConfig: {
            ...currentConfig,
            openingHoursNote: nextHours,
          },
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "Opening hours could not be saved.");
      setSavedHours(nextHours);
      toast.success(`Opening hours saved as ${nextHours}.`);
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Opening hours could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="bs-card p-5 sm:p-6" id="opening-hours">
      <p className="bs-kicker">Opening hours</p>
      <h2 className="bs-display mt-1 text-2xl">Update the hours customers should see.</h2>
      <p className="mt-2 break-words text-sm leading-relaxed text-[var(--bs-muted)]">
        The live website currently shows: {cleanDiscovered || "Hours were not found."} Save the
        approved hours here. After the website is updated, those saved hours replace the
        placeholder on the customer site.
      </p>
      {hoursAreConfirmed(savedHours) ? (
        <p className="mt-4 rounded-xl border border-[#b9d8c6] bg-[#edf7f1] p-3 text-sm text-[#1f6b4a]">
          Saved in BOMI: <strong>{savedHours}</strong>
        </p>
      ) : (
        <p className="mt-4 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
          No confirmed hours are saved in BOMI yet.
        </p>
      )}
      <label className="bs-label mt-4">
        Hours shown to customers
        <input
          className="bs-input mt-1"
          value={hours}
          onChange={(event) => setHours(event.target.value)}
          placeholder="8:00am to 11:00pm"
        />
      </label>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-[#8c2424]">
          {error}
        </p>
      ) : null}
      <button type="submit" className="bs-btn bs-btn-primary mt-4" disabled={busy}>
        {busy ? "Saving…" : "Save hours"}
      </button>
    </form>
  );
}

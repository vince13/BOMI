"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";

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
  const stored =
    typeof publicConfig.openingHoursNote === "string" ? publicConfig.openingHoursNote : "";
  const [hours, setHours] = useState(stored || discoveredHours);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/bomi/commerce/storefronts/${encodeURIComponent(storefrontId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          publicConfig: {
            ...publicConfig,
            openingHoursNote: hours.trim(),
          },
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "Opening hours could not be saved.");
      toast.success("Opening hours saved. The existing website is unchanged.");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Opening hours could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="bs-card p-5 sm:p-6">
      <p className="bs-kicker">Opening hours</p>
      <h2 className="bs-display mt-1 text-2xl">Keep the website hours visible.</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
        The existing website currently says: {discoveredHours || "Hours were not found."} Change the
        BOMI value if needed. The customer website stays as it is until you decide otherwise.
      </p>
      <label className="bs-label mt-4">
        Hours shown in BOMI
        <input
          className="bs-input mt-1"
          value={hours}
          onChange={(event) => setHours(event.target.value)}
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

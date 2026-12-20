"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { hostnameFromWebsiteUrl } from "../../../lib/storefront-onboarding-route";

export function ConfirmExistingWebsiteUrl({
  storefrontId,
  publicConfig,
}: {
  storefrontId: string;
  publicConfig: Record<string, unknown>;
}) {
  const router = useRouter();
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const hostname = hostnameFromWebsiteUrl(websiteUrl);
    if (!hostname) {
      setError("Enter the established website address, for example yourbusiness.com.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/bomi/commerce/storefronts/${encodeURIComponent(storefrontId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          publicConfig: {
            ...publicConfig,
            websiteOnboardingRoute: "existing_website",
            existingWebsiteUrl: `https://${hostname}`,
            retainExistingWebsiteImagery: true,
          },
        }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The website address could not be saved.");
        return;
      }
      router.refresh();
    } catch {
      setError("The website address could not be saved. Reload and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="bs-card p-5 sm:p-6">
      <p className="bs-kicker">Step 1</p>
      <h2 className="bs-display mt-1 text-2xl">Identify the existing website.</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
        BOMI will keep this customer website and connect commerce to it. Do not enter a BOMI
        preview address.
      </p>
      <label htmlFor="existing-website-url" className="bs-label mt-4">
        Website address
      </label>
      <input
        id="existing-website-url"
        className="bs-input"
        value={websiteUrl}
        onChange={(event) => setWebsiteUrl(event.target.value)}
        placeholder="yourbusiness.com"
        required
      />
      {error ? (
        <p role="alert" className="mt-3 rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]">
          {error}
        </p>
      ) : null}
      <button type="submit" className="bs-btn bs-btn-primary mt-4" disabled={saving}>
        {saving ? "Saving…" : "Use this website"}
      </button>
    </form>
  );
}

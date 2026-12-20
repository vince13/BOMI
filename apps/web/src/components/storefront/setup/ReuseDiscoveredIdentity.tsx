"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import { samePhone, sameText, textConfig } from "../../../lib/storefront-onboarding-route";

export function ReuseDiscoveredIdentity({
  storefrontId,
  name,
  publicConfig,
  discovered,
}: {
  storefrontId: string;
  name: string;
  publicConfig: Record<string, unknown>;
  discovered: {
    businessName: string;
    contactEmail: string;
    contactPhone: string;
    address: string;
    tagline: string;
    description: string;
  } | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (!discovered) return null;
  const storedEmail = textConfig(publicConfig, "contactEmail");
  const storedPhone = textConfig(publicConfig, "contactPhone");
  const storedAddress = textConfig(publicConfig, "address");
  const needsReuse =
    (discovered.contactEmail && !storedEmail) ||
    (discovered.contactPhone && !storedPhone) ||
    (discovered.address && !storedAddress) ||
    (discovered.contactEmail && storedEmail && !sameText(storedEmail, discovered.contactEmail)) ||
    (discovered.contactPhone && storedPhone && !samePhone(storedPhone, discovered.contactPhone)) ||
    (discovered.address && storedAddress && !sameText(storedAddress, discovered.address));
  if (!needsReuse) return null;

  async function reuse() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/bomi/commerce/storefronts/${encodeURIComponent(storefrontId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          name: discovered?.businessName || name,
          publicConfig: {
            ...publicConfig,
            contactEmail: discovered?.contactEmail || storedEmail,
            contactPhone: discovered?.contactPhone || storedPhone,
            address: discovered?.address || storedAddress,
            tagline: textConfig(publicConfig, "tagline") || discovered?.tagline || "",
            description: textConfig(publicConfig, "description") || discovered?.description || "",
            retainExistingWebsiteImagery: true,
          },
        }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The website details could not be reused.");
        return;
      }
      toast.success("Existing website details saved for confirmation.");
      router.refresh();
    } catch {
      setError("The website details could not be reused. Reload and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bs-card p-5 sm:p-6">
      <p className="bs-kicker">Confirm reused details</p>
      <h2 className="bs-display mt-1 text-2xl">Use the website information already published.</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
        BOMI found contact details on the existing website. Confirm them once instead of typing
        them again. This does not publish products, prices or policies.
      </p>
      <dl className="mt-4 grid gap-2 text-sm">
        <div>Email: {discovered.contactEmail || "Not found"}</div>
        <div>Phone: {discovered.contactPhone || "Not found"}</div>
        <div>Address: {discovered.address || "Not found"}</div>
      </dl>
      {error ? (
        <p role="alert" className="mt-3 rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]">
          {error}
        </p>
      ) : null}
      <button type="button" className="bs-btn bs-btn-primary mt-4" disabled={saving} onClick={() => void reuse()}>
        {saving ? "Saving…" : "Confirm website details"}
      </button>
    </section>
  );
}

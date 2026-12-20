"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import type { SetupStep } from "../../../lib/storefront-workspace.server";

export function PublishControls({
  storefrontId,
  status,
  publicationState,
  checklist,
  onboardingRoute = "new_website",
}: {
  storefrontId: string;
  status: string;
  publicationState: string;
  checklist: readonly SetupStep[];
  onboardingRoute?: "new_website" | "existing_website";
}) {
  const router = useRouter();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const missing = checklist.filter((step) => step.id !== "publish" && !step.complete);
  const published = status === "active" && publicationState === "published";

  async function update(body: Record<string, unknown>, message: string) {
    setSaving(true);
    setError("");
    try {
      const response = await fetch(
        `/api/bomi/commerce/storefronts/${encodeURIComponent(storefrontId)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          body: JSON.stringify(body),
        },
      );
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(result.message ?? "The storefront could not be updated.");
        return;
      }
      toast.success(message);
      router.refresh();
    } catch {
      setError("The storefront could not be updated. No changes were saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bs-card p-5 sm:p-6">
      <p className="bs-kicker">Publication</p>
      <h2 className="bs-display mt-1 text-2xl">
        {published
          ? onboardingRoute === "existing_website"
            ? "BOMI commerce is live on the existing website."
            : "Your storefront is live."
          : onboardingRoute === "existing_website"
            ? "The website can stay live while commerce waits."
            : "Ready when you are."}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
        {published
          ? "Customers with access to your storefront address and API credentials can see the published menu."
          : missing.length === 0
            ? "Every setup step is complete. Review the preview, then publish."
            : onboardingRoute === "existing_website"
              ? "The existing website stays in place. BOMI commerce stays unpublished until the business approves products, prices, fulfilment and policies. An empty catalogue is a commerce gap, not a missing website."
              : "Publication stays unavailable until the remaining setup steps are complete and the business has approved the catalogue, prices, photographs, fulfilment and policies. You can still preview at any time."}
      </p>
      {missing.length > 0 ? (
        <ul className="mt-4 space-y-1.5 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-xs text-[#7a4a12]">
          {missing.map((step) => (
            <li key={step.id}>
              • {step.title} — {step.description}
            </li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
        >
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-2">
        {published ? (
          <>
            <button
              type="button"
              className="bs-btn bs-btn-light"
              disabled={saving}
              onClick={() => update({ publicationState: "withdrawn" }, "Storefront withdrawn.")}
            >
              Withdraw from customers
            </button>
            <button
              type="button"
              className="bs-btn bs-btn-ghost"
              disabled={saving}
              onClick={() => update({ status: "suspended" }, "Storefront suspended.")}
            >
              Pause storefront
            </button>
          </>
        ) : (
          <button
            type="button"
            className="bs-btn bs-btn-accent"
            disabled={saving || missing.length > 0}
            onClick={() =>
              update({ status: "active", publicationState: "published" }, "Storefront published.")
            }
          >
            {saving
              ? "Publishing…"
              : onboardingRoute === "existing_website"
                ? "Publish BOMI commerce"
                : "Publish storefront"}
          </button>
        )}
      </div>
    </section>
  );
}

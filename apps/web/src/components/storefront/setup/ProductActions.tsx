"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";

export function ProductActions({
  productId,
  storefrontId,
  priceListId,
  publicationStatus,
  productStatus,
}: {
  productId: string;
  storefrontId: string | null;
  priceListId: string | null;
  publicationStatus: string | null;
  productStatus: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const published = publicationStatus === "published";

  async function act(mode: "publish" | "withdraw") {
    if (!storefrontId) return;
    setSaving(true);
    try {
      const response = await fetch(
        `/api/bomi/commerce/products/${encodeURIComponent(productId)}/${mode}`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          body: JSON.stringify(
            mode === "publish" ? { storefrontId, priceListId } : { storefrontId },
          ),
        },
      );
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        toast.error(body.message ?? "The publication could not be updated.");
        return;
      }
      toast.success(mode === "publish" ? "Product published." : "Product withdrawn.");
      router.refresh();
    } catch {
      toast.error("The publication could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  async function activate() {
    setSaving(true);
    try {
      const response = await fetch(`/api/bomi/commerce/products/${encodeURIComponent(productId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ status: "active" }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        toast.error(body.message ?? "The product could not be marked ready.");
        return;
      }
      toast.success("Product marked ready to publish.");
      router.refresh();
    } catch {
      toast.error("The product could not be marked ready.");
    } finally {
      setSaving(false);
    }
  }

  if (!storefrontId) {
    return <span className="text-xs text-[var(--bs-muted)]">No active price list</span>;
  }
  return (
    <div className="flex w-full flex-row flex-wrap items-stretch gap-2 lg:flex-col">
      {productStatus === "draft" ? (
        <button
          type="button"
          className="bs-btn bs-btn-light px-3 py-2 text-xs"
          disabled={saving}
          onClick={() => void activate()}
        >
          {saving ? "Working…" : "Mark ready"}
        </button>
      ) : null}
      <button
        type="button"
        className={`bs-btn ${published ? "bs-btn-light" : "bs-btn-accent"} px-3 py-2 text-xs`}
        disabled={saving || (!published && (productStatus !== "active" || !priceListId))}
        onClick={() => act(published ? "withdraw" : "publish")}
        title={
          !published && productStatus !== "active"
            ? "Mark the product ready before publishing it to the storefront"
            : !published && !priceListId
              ? "Create a price list first"
              : undefined
        }
      >
        {saving ? "Working…" : published ? "Withdraw" : "Publish to storefront"}
      </button>
    </div>
  );
}

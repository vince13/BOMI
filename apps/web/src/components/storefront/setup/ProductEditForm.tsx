"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import { slugifyProduct } from "../../../lib/storefront-catalogue-client";

export function ProductEditForm({
  productId,
  name,
  slug,
  description,
  websiteSlug,
  categoryId,
  categories,
  priceListId,
  variantId,
  priceMinor,
  availabilityStatus,
}: {
  productId: string;
  name: string;
  slug: string;
  description: string | null;
  websiteSlug: string;
  categoryId: string | null;
  categories: ReadonlyArray<{ id: string; name: string }>;
  priceListId: string | null;
  variantId: string | null;
  priceMinor: number;
  availabilityStatus: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [nextName, setNextName] = useState(name);
  const [nextSlug, setNextSlug] = useState(slug);
  const [nextDescription, setNextDescription] = useState(description ?? "");
  const [nextWebsiteSlug, setNextWebsiteSlug] = useState(websiteSlug);
  const [nextCategoryId, setNextCategoryId] = useState(categoryId ?? "");
  const [nextPrice, setNextPrice] = useState(String(Math.round(priceMinor / 100)));
  const [nextAvailability, setNextAvailability] = useState(availabilityStatus ?? "in_stock");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const priceValue = Number.parseFloat(nextPrice);
    if (!nextName.trim() || !Number.isFinite(priceValue) || priceValue < 0) {
      setError("Add a product name and a valid price.");
      return;
    }
    setSaving(true);
    try {
      const productResponse = await fetch(`/api/bomi/commerce/products/${encodeURIComponent(productId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          name: nextName.trim(),
          slug: slugifyProduct(nextSlug || nextName),
          description: nextDescription.trim() || null,
          categoryId: nextCategoryId || null,
          attributes: nextWebsiteSlug.trim()
            ? { websiteSlug: nextWebsiteSlug.trim().replace(/^\/products\//, "") }
            : {},
        }),
      });
      const productBody = (await productResponse.json()) as { message?: string };
      if (!productResponse.ok) throw new Error(productBody.message ?? "The product could not be updated.");
      if (priceListId && variantId) {
        const priceResponse = await fetch(
          `/api/bomi/commerce/price-lists/${encodeURIComponent(priceListId)}/prices`,
          {
            method: "POST",
            headers: { "content-type": "application/json", "x-bomi-request": "1" },
            body: JSON.stringify({
              variantId,
              amountMinor: Math.round(priceValue * 100),
              taxBehavior: "unspecified",
            }),
          },
        );
        const priceBody = (await priceResponse.json()) as { message?: string };
        if (!priceResponse.ok) throw new Error(priceBody.message ?? "The price could not be saved.");
        const availabilityResponse = await fetch("/api/bomi/commerce/availability", {
          method: "POST",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          body: JSON.stringify({
            variantId,
            availabilityStatus: nextAvailability,
          }),
        });
        const availabilityBody = (await availabilityResponse.json()) as { message?: string };
        if (!availabilityResponse.ok) {
          throw new Error(availabilityBody.message ?? "Availability could not be saved.");
        }
      }
      toast.success("Product updated. It is still unpublished until you choose Publish.");
      setOpen(false);
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The product could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="bs-btn bs-btn-light px-3 py-2 text-xs" onClick={() => setOpen(true)}>
        Edit
      </button>
    );
  }

  return (
    <form onSubmit={save} className="mt-3 grid gap-3 rounded-xl border border-[var(--bs-line)] bg-white p-3">
      <label className="bs-label">
        Name
        <input className="bs-input mt-1" value={nextName} onChange={(event) => setNextName(event.target.value)} required />
      </label>
      <label className="bs-label">
        Description
        <textarea
          className="bs-textarea mt-1"
          value={nextDescription}
          onChange={(event) => setNextDescription(event.target.value)}
        />
      </label>
      <label className="bs-label">
        Catalogue slug
        <input className="bs-input mt-1" value={nextSlug} onChange={(event) => setNextSlug(event.target.value)} />
      </label>
      <label className="bs-label">
        Existing website address
        <input
          className="bs-input mt-1"
          value={nextWebsiteSlug}
          onChange={(event) => setNextWebsiteSlug(event.target.value)}
          placeholder="party-jollof-rice"
        />
      </label>
      <label className="bs-label">
        Category
        <select
          className="bs-select mt-1"
          value={nextCategoryId}
          onChange={(event) => setNextCategoryId(event.target.value)}
        >
          <option value="">Uncategorised</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>
      <label className="bs-label">
        Price (₦)
        <input
          className="bs-input mt-1"
          type="number"
          min="0"
          value={nextPrice}
          onChange={(event) => setNextPrice(event.target.value)}
          required
        />
      </label>
      <label className="bs-label">
        Availability
        <select
          className="bs-select mt-1"
          value={nextAvailability}
          onChange={(event) => setNextAvailability(event.target.value)}
        >
          <option value="in_stock">In stock</option>
          <option value="made_to_order">Made to order</option>
          <option value="preorder">Pre-order</option>
          <option value="out_of_stock">Out of stock</option>
        </select>
      </label>
      {error ? (
        <p role="alert" className="text-sm text-[#8c2424]">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="bs-btn bs-btn-primary px-3 py-2 text-xs" disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </button>
        <button type="button" className="bs-btn bs-btn-light px-3 py-2 text-xs" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

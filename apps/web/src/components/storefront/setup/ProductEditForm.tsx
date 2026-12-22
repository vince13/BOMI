"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import { MAX_PRODUCT_CHOICES, slugifyProduct } from "../../../lib/storefront-catalogue-client";
import { sourceLimitedAvailability } from "../../../lib/storefront-availability-display";

interface EditableVariant {
  id: string;
  sku: string;
  name: string;
  optionValues: Record<string, unknown>;
  priceMinor: number;
  availabilityStatus: string | null;
}

function optionText(values: Record<string, unknown>): string {
  return Object.entries(values)
    .map(([key, value]) => `${key}=${String(value)}`)
    .join(", ");
}

function parseOptionText(value: string): Record<string, string> {
  return Object.fromEntries(
    value
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [key, ...rest] = part.split("=");
        return [key.trim(), rest.join("=").trim()];
      })
      .filter(([key, entry]) => key && entry),
  );
}

export function ProductEditForm({
  productId,
  name,
  slug,
  description,
  websiteSlug,
  categoryId,
  categories,
  attributes,
  priceListId,
  variants,
}: {
  productId: string;
  name: string;
  slug: string;
  description: string | null;
  websiteSlug: string;
  categoryId: string | null;
  categories: ReadonlyArray<{ id: string; name: string }>;
  attributes: Record<string, unknown>;
  priceListId: string | null;
  variants: ReadonlyArray<EditableVariant>;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [nextName, setNextName] = useState(name);
  const [nextSlug, setNextSlug] = useState(slug);
  const [nextDescription, setNextDescription] = useState(description ?? "");
  const [nextWebsiteSlug, setNextWebsiteSlug] = useState(websiteSlug);
  const [nextCategoryId, setNextCategoryId] = useState(categoryId ?? "");
  const [nextVariants, setNextVariants] = useState(
    variants.map((variant) => ({
      ...variant,
      price: String(Math.round(variant.priceMinor / 100)),
      availabilityStatus: variant.availabilityStatus ?? "in_stock",
      options: optionText(variant.optionValues),
    })),
  );
  const [newVariantName, setNewVariantName] = useState("");
  const [newVariantPrice, setNewVariantPrice] = useState("");
  const [newVariantOptions, setNewVariantOptions] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const parsedVariants = nextVariants.map((variant) => ({
      ...variant,
      priceValue: Number.parseFloat(variant.price),
    }));
    if (!nextName.trim() || parsedVariants.some((variant) => !Number.isFinite(variant.priceValue) || variant.priceValue < 0)) {
      setError("Add a product name and a valid price for every variant.");
      return;
    }
    setSaving(true);
    try {
      const nextAttributes = { ...attributes };
      const websiteAddress = nextWebsiteSlug.trim().replace(/^\/products\//, "");
      if (websiteAddress) nextAttributes.websiteSlug = websiteAddress;
      else delete nextAttributes.websiteSlug;
      const productResponse = await fetch(`/api/bomi/commerce/products/${encodeURIComponent(productId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          name: nextName.trim(),
          slug: slugifyProduct(nextSlug || nextName),
          description: nextDescription.trim() || null,
          categoryId: nextCategoryId || null,
          attributes: nextAttributes,
          variants: parsedVariants.map((variant, index) => ({
            ...(variant.id ? { id: variant.id } : {}),
            sku: variant.sku || `${slugifyProduct(nextSlug || nextName).toUpperCase()}-${index + 1}`,
            name: variant.name.trim() || `Variant ${index + 1}`,
            optionValues: parseOptionText(variant.options),
            position: index,
            status: "draft",
          })),
        }),
      });
      const productBody = (await productResponse.json()) as {
        message?: string;
        variants?: Array<{ id: string; sku: string; name: string }>;
      };
      if (!productResponse.ok) throw new Error(productBody.message ?? "The product could not be updated.");
      const savedVariants = productBody.variants ?? [];
      if (priceListId) {
        for (const [index, variant] of parsedVariants.entries()) {
          const variantId =
            variant.id ||
            savedVariants.find((entry) => entry.sku === (variant.sku || `${slugifyProduct(nextSlug || nextName).toUpperCase()}-${index + 1}`))
              ?.id ||
            savedVariants.find((entry) => entry.name === variant.name)?.id;
          if (!variantId) throw new Error("A saved variant could not be priced.");
          const priceResponse = await fetch(
            `/api/bomi/commerce/price-lists/${encodeURIComponent(priceListId)}/prices`,
            {
              method: "POST",
              headers: { "content-type": "application/json", "x-bomi-request": "1" },
              body: JSON.stringify({
                variantId,
                amountMinor: Math.round(variant.priceValue * 100),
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
              availabilityStatus: variant.availabilityStatus,
            }),
          });
          const availabilityBody = (await availabilityResponse.json()) as { message?: string };
          if (!availabilityResponse.ok) {
            throw new Error(availabilityBody.message ?? "Availability could not be saved.");
          }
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
    <form onSubmit={save} className="mt-3 grid min-w-0 max-w-full gap-3 rounded-xl border border-[var(--bs-line)] bg-white p-3">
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
      {sourceLimitedAvailability(attributes) ? (
        <p className="rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-xs leading-relaxed text-[#7a4a12]">
          The existing website marks this product as limited availability. BOMI currently records the
          sellable state as in stock and keeps the original limited value. Limited is not ordinary
          in-stock inventory.
        </p>
      ) : null}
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
      {nextVariants.map((variant, index) => (
        <fieldset key={variant.id} className="grid gap-3 rounded-xl border border-[var(--bs-line)] p-3 sm:grid-cols-2">
          <legend className="px-1 text-xs font-semibold text-[var(--bs-muted)]">{variant.name}</legend>
          <label className="bs-label">
            Price (₦)
            <input
              className="bs-input mt-1"
              type="number"
              min="0"
              value={variant.price}
              onChange={(event) =>
                setNextVariants((current) =>
                  current.map((entry, entryIndex) =>
                    entryIndex === index ? { ...entry, price: event.target.value } : entry,
                  ),
                )
              }
              required
            />
          </label>
          <label className="bs-label">
            Availability
            <select
              className="bs-select mt-1"
              value={variant.availabilityStatus}
              onChange={(event) =>
                setNextVariants((current) =>
                  current.map((entry, entryIndex) =>
                    entryIndex === index ? { ...entry, availabilityStatus: event.target.value } : entry,
                  ),
                )
              }
            >
              <option value="in_stock">In stock</option>
              <option value="made_to_order">Made to order</option>
              <option value="preorder">Pre-order</option>
              <option value="out_of_stock">Out of stock</option>
            </select>
          </label>
          <label className="bs-label sm:col-span-2">
            Variant name
            <input
              className="bs-input mt-1"
              value={variant.name}
              onChange={(event) =>
                setNextVariants((current) =>
                  current.map((entry, entryIndex) =>
                    entryIndex === index ? { ...entry, name: event.target.value } : entry,
                  ),
                )
              }
            />
          </label>
          <label className="bs-label sm:col-span-2">
            Option values
            <input
              className="bs-input mt-1"
              value={variant.options}
              onChange={(event) =>
                setNextVariants((current) =>
                  current.map((entry, entryIndex) =>
                    entryIndex === index ? { ...entry, options: event.target.value } : entry,
                  ),
                )
              }
              placeholder="Protein=Chicken, Portion=Regular"
            />
          </label>
        </fieldset>
      ))}
      <p className="text-xs leading-relaxed text-[var(--bs-muted)]">
        Add more customer choices (cake sizes, portions, proteins). Each variant price is the full
        checkout price for that choice. You can have up to {MAX_PRODUCT_CHOICES} variants per product.
      </p>
      <div className="grid gap-3 rounded-xl border border-dashed border-[var(--bs-line)] p-3 sm:grid-cols-3">
        <label className="bs-label">
          New choice name
          <input className="bs-input mt-1" value={newVariantName} onChange={(event) => setNewVariantName(event.target.value)} />
        </label>
        <label className="bs-label">
          Full price (₦)
          <input className="bs-input mt-1" type="number" min="0" value={newVariantPrice} onChange={(event) => setNewVariantPrice(event.target.value)} />
        </label>
        <label className="bs-label">
          New option values
          <input className="bs-input mt-1" value={newVariantOptions} onChange={(event) => setNewVariantOptions(event.target.value)} placeholder="Size=Family" />
        </label>
        <button
          type="button"
          className="bs-btn bs-btn-light px-3 py-2 text-xs sm:col-span-3 justify-self-start"
          onClick={() => {
            if (!newVariantName.trim()) return;
            if (nextVariants.length >= MAX_PRODUCT_CHOICES) {
              setError(`This product can have at most ${MAX_PRODUCT_CHOICES} choices.`);
              return;
            }
            setNextVariants((current) => [
              ...current,
              {
                id: "",
                sku: "",
                name: newVariantName.trim(),
                optionValues: parseOptionText(newVariantOptions),
                priceMinor: Math.round(Number.parseFloat(newVariantPrice || "0") * 100),
                availabilityStatus: "in_stock",
                price: newVariantPrice || "0",
                options: newVariantOptions,
              },
            ]);
            setNewVariantName("");
            setNewVariantPrice("");
            setNewVariantOptions("");
          }}
        >
          Add choice
        </button>
      </div>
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

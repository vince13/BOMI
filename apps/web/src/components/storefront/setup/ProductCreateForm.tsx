"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import {
  attachProductImages,
  ensurePriceList,
  finalizeProduct,
  MAX_PRODUCT_IMAGES,
  slugifyProduct,
  type CreatedProduct,
  type PriceListChoice,
} from "../../../lib/storefront-catalogue-client";

type DraftImageRow = { key: string; url: string; file: File | null };

function newImageRow(): DraftImageRow {
  return { key: `${Date.now()}-${Math.random().toString(36).slice(2)}`, url: "", file: null };
}

export function ProductCreateForm({
  storefrontId,
  businessId,
  categories,
  priceLists,
}: {
  storefrontId: string;
  businessId: string;
  categories: ReadonlyArray<{ id: string; slug: string; name: string }>;
  priceLists: readonly PriceListChoice[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [price, setPrice] = useState("");
  const [optionName, setOptionName] = useState("");
  const [optionPrice, setOptionPrice] = useState("");
  const [availability, setAvailability] = useState("");
  const [leadTime, setLeadTime] = useState("");
  const [imageRows, setImageRows] = useState<DraftImageRow[]>([newImageRow()]);
  const [websiteSlug, setWebsiteSlug] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const priceValue = Number.parseFloat(price);
    if (!name.trim() || !Number.isFinite(priceValue) || priceValue < 0) {
      setError("Add a product name and a valid price.");
      return;
    }
    if (!availability) {
      setError("Choose the approved availability for this product.");
      return;
    }
    setSaving(true);
    try {
      const priceListId = await ensurePriceList(businessId, priceLists);
      const product = await fetch("/api/bomi/commerce/products", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          businessId,
          ...(categoryId ? { categoryId } : {}),
          slug: slugifyProduct(slug || name),
          name: name.trim(),
          description: description.trim() || null,
          productType: "menu_item",
          status: "draft",
          attributes: websiteSlug.trim()
            ? { websiteSlug: websiteSlug.trim().replace(/^\/products\//, "") }
            : {},
          variants: [
            {
              sku: `${slugifyProduct(slug || name)
                .toUpperCase()
                .slice(0, 24)}-${Date.now().toString(36).toUpperCase().slice(-4)}`,
              name: "Standard",
              optionValues: {},
              position: 0,
              status: "active",
            },
            ...(optionName.trim() && Number.isFinite(Number.parseFloat(optionPrice))
              ? [
                  {
                    sku: `${slugifyProduct(slug || name)
                      .toUpperCase()
                      .slice(0, 20)}-${Date.now().toString(36).toUpperCase().slice(-4)}-B`,
                    name: optionName.trim(),
                    optionValues: { option: optionName.trim() },
                    position: 1,
                    status: "active",
                  },
                ]
              : []),
          ],
        }),
      });
      const created = (await product.json()) as CreatedProduct & { message?: string };
      if (!product.ok) throw new Error(created.message ?? "The product could not be created.");
      await finalizeProduct({
        product: created,
        businessId,
        storefrontId,
        priceListId,
        priceMinor: Math.round(priceValue * 100),
        additionalVariants:
          optionName.trim() && Number.isFinite(Number.parseFloat(optionPrice))
            ? [
                {
                  variantId: created.variants[1]?.id ?? "",
                  priceMinor: Math.round(Number.parseFloat(optionPrice) * 100),
                },
              ].filter((entry) => Boolean(entry.variantId))
            : [],
        availabilityStatus: availability,
        leadTimeMinutes: leadTime.trim() ? Number.parseInt(leadTime, 10) : null,
        publishToStorefront: false,
      });
      await attachProductImages({
        businessId,
        productId: created.id,
        productName: name.trim(),
        images: imageRows.map((row) => ({ url: row.url, file: row.file, altText: name.trim() })),
      });
      toast.success(`${name.trim()} saved as a draft. Publish it only after approval.`);
      setName("");
      setSlug("");
      setSlugTouched(false);
      setDescription("");
      setPrice("");
      setOptionName("");
      setOptionPrice("");
      setImageRows([newImageRow()]);
      setWebsiteSlug("");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "The product could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="bs-card p-5 sm:p-6">
      <p className="bs-kicker">Add a product</p>
      <h2 className="bs-display mt-1 text-2xl">Something new on the menu.</h2>
      <p className="mt-2 text-sm text-[var(--bs-muted)]">
        Save the product as a draft first. It stays off the public menu until you publish it
        from the catalogue list after business approval.
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="product-name" className="bs-label">
            Name
          </label>
          <input
            id="product-name"
            className="bs-input"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (!slugTouched) setSlug(slugifyProduct(event.target.value));
            }}
            placeholder="Approved product name"
            required
          />
        </div>
        <div>
          <label htmlFor="product-website-slug" className="bs-label">
            Existing website address <span className="normal-case tracking-normal">(optional)</span>
          </label>
          <input
            id="product-website-slug"
            className="bs-input"
            value={websiteSlug}
            onChange={(event) => setWebsiteSlug(event.target.value)}
            placeholder="existing-page-name"
          />
          <p className="mt-1 text-xs text-[var(--bs-muted)]">
            Use this when the product should keep a current website page. Leave the image blank to
            keep the existing website photograph for that address.
          </p>
        </div>
        <div>
          <label htmlFor="product-slug" className="bs-label">
            Catalogue slug
          </label>
          <input
            id="product-slug"
            className="bs-input"
            value={slug}
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(slugifyProduct(event.target.value));
            }}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="product-description" className="bs-label">
            Description
          </label>
          <textarea
            id="product-description"
            className="bs-textarea"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Approved customer-facing description"
          />
        </div>
        <div>
          <label htmlFor="product-category" className="bs-label">
            Category
          </label>
          <select
            id="product-category"
            className="bs-select"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">Uncategorised</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="product-price" className="bs-label">
            Price (₦)
          </label>
          <input
            id="product-price"
            className="bs-input"
            type="number"
            min="0"
            step="100"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            placeholder="Approved price"
            required
          />
        </div>
        <div className="sm:col-span-2 rounded-xl border border-[#e7dfd2] bg-[#fbf7f0] p-3">
          <p className="text-xs font-semibold text-[var(--bs-ink)]">Optional second choice for customers</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
            Use this when shoppers pick between two versions at checkout (for example{" "}
            <span className="font-medium">Regular</span> and <span className="font-medium">Large</span>). The
            price above is for the first choice (<span className="font-medium">Standard</span>). The option
            price below is the <span className="font-medium">full price</span> for the second choice—not an
            extra amount added on top of the base price. Leave both fields blank for a single-price product.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="product-option-name" className="bs-label">
                Second choice name
              </label>
              <input
                id="product-option-name"
                className="bs-input"
                value={optionName}
                onChange={(event) => setOptionName(event.target.value)}
                placeholder="e.g. Large"
              />
            </div>
            <div>
              <label htmlFor="product-option-price" className="bs-label">
                Second choice price (₦)
              </label>
              <input
                id="product-option-price"
                className="bs-input"
                type="number"
                min="0"
                step="100"
                value={optionPrice}
                onChange={(event) => setOptionPrice(event.target.value)}
                placeholder="Full price for that choice"
              />
            </div>
          </div>
        </div>
        <div>
          <label htmlFor="product-availability" className="bs-label">
            Availability
          </label>
          <select
            id="product-availability"
            className="bs-select"
            value={availability}
            onChange={(event) => setAvailability(event.target.value)}
          >
            <option value="">Choose availability</option>
            <option value="in_stock">In stock</option>
            <option value="made_to_order">Made to order</option>
            <option value="preorder">Pre-order</option>
            <option value="out_of_stock">Out of stock</option>
          </select>
        </div>
        <div>
          <label htmlFor="product-lead" className="bs-label">
            Prep time (minutes)
          </label>
          <input
            id="product-lead"
            className="bs-input"
            type="number"
            min="0"
            value={leadTime}
            onChange={(event) => setLeadTime(event.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <p className="bs-label">
            Product photos <span className="normal-case tracking-normal">(optional, up to {MAX_PRODUCT_IMAGES})</span>
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
            Add a public HTTPS link or upload a file. The first photo becomes the primary image. New photos
            stay <span className="font-medium">pending</span> until you approve them in Media library.
            Leave empty to keep an existing website photograph when the website address is set above.
          </p>
          <div className="mt-3 grid gap-3">
            {imageRows.map((row, index) => (
              <CreateImageRow
                key={row.key}
                index={index}
                row={row}
                onUrlChange={(url) =>
                  setImageRows((rows) =>
                    rows.map((entry) => (entry.key === row.key ? { ...entry, url, file: null } : entry)),
                  )
                }
                onFileChange={(file) =>
                  setImageRows((rows) =>
                    rows.map((entry) => (entry.key === row.key ? { ...entry, file, url: "" } : entry)),
                  )
                }
                onRemove={() => setImageRows((rows) => rows.filter((entry) => entry.key !== row.key))}
                canRemove={imageRows.length > 1}
              />
            ))}
            {imageRows.length < MAX_PRODUCT_IMAGES ? (
              <button
                type="button"
                className="bs-btn bs-btn-light justify-self-start text-xs"
                onClick={() => setImageRows((rows) => [...rows, newImageRow()])}
              >
                Add another photo
              </button>
            ) : null}
          </div>
        </div>
      </div>
      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
        >
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex justify-end">
        <button type="submit" className="bs-btn bs-btn-primary" disabled={saving}>
          {saving ? "Saving draft…" : "Save draft product"}
        </button>
      </div>
    </form>
  );
}

function CreateImageRow({
  index,
  row,
  onUrlChange,
  onFileChange,
  onRemove,
  canRemove,
}: {
  index: number;
  row: DraftImageRow;
  onUrlChange: (url: string) => void;
  onFileChange: (file: File | null) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  return (
    <div className="rounded-xl border border-[var(--bs-line)] bg-white p-3">
      <p className="text-xs font-semibold text-[var(--bs-muted)]">
        Photo {index + 1}
        {index === 0 ? " · primary when approved" : ""}
      </p>
      <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <label className="bs-label text-[0.68rem]">HTTPS image URL</label>
          <input
            className="bs-input"
            value={row.url}
            onChange={(event) => onUrlChange(event.target.value)}
            placeholder="https://yoursite.com/images/dish.jpg"
            disabled={Boolean(row.file)}
          />
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="bs-btn bs-btn-light cursor-pointer text-xs">
            {row.file ? row.file.name : "Upload file"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
            />
          </label>
          {canRemove ? (
            <button type="button" className="bs-btn bs-btn-light text-xs" onClick={onRemove}>
              Remove
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

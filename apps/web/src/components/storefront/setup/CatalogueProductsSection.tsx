"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ProductActions } from "./ProductActions";
import { ProductEditForm } from "./ProductEditForm";
import { ProductMediaManager } from "./ProductMediaManager";
import { ProductMediaThumb } from "./ProductMediaThumb";
import { StatusPill } from "./SetupPrimitives";
import { representativeAvailabilityLabel } from "../../../lib/storefront-availability-display";

export interface CatalogueProductItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  status: string;
  categoryId: string | null;
  categoryName: string;
  publication: string | null;
  priceMinor: number;
  availabilityStatus: string | null;
  websiteSlug: string;
  attributes: Record<string, unknown>;
  images: Array<{
    mediaId: string;
    url: string;
    altText: string | null;
    status: string;
    position: number;
    publicPath: string;
  }>;
  variants: Array<{
    id: string;
    sku: string;
    name: string;
    optionValues: Record<string, unknown>;
    priceMinor: number;
    availabilityStatus: string | null;
  }>;
}

type SortKey = "name" | "price-asc" | "price-desc" | "category";
type FilterKey = "all" | "on-storefront" | "not-on-storefront" | "draft";

function customerPhotoLine(images: CatalogueProductItem["images"]): string {
  const approved = images.filter((image) => image.status === "approved").length;
  const pending = images.filter((image) => image.status === "pending").length;
  if (approved > 0) {
    return `Customers see ${approved} approved photo${approved === 1 ? "" : "s"}${pending > 0 ? ` · ${pending} still pending approval` : ""}`;
  }
  if (pending > 0) {
    return `${pending} photo${pending === 1 ? "" : "s"} pending — approve in Media library before customers see them`;
  }
  if (images.length > 0) {
    return "Photos linked but none are approved for customers yet";
  }
  return "No photos yet — add URLs, upload, or approve in Media library";
}

export function CatalogueProductsSection({
  storefrontId,
  businessId,
  defaultPriceListId,
  categories,
  products,
  existingWebsite,
  discoveryProductUrls,
}: {
  storefrontId: string;
  businessId: string;
  defaultPriceListId: string | null;
  categories: ReadonlyArray<{ id: string; slug: string; name: string }>;
  products: readonly CatalogueProductItem[];
  existingWebsite: boolean;
  discoveryProductUrls: readonly string[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [sort, setSort] = useState<SortKey>("name");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  function toggleExpanded(productId: string) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  const visible = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    let list = [...products];
    if (normalized) {
      list = list.filter(
        (product) =>
          product.name.toLowerCase().includes(normalized) ||
          product.slug.toLowerCase().includes(normalized) ||
          product.websiteSlug.toLowerCase().includes(normalized),
      );
    }
    if (filter === "on-storefront") {
      list = list.filter((product) => product.publication === "published");
    } else if (filter === "not-on-storefront") {
      list = list.filter((product) => product.publication !== "published");
    } else if (filter === "draft") {
      list = list.filter((product) => product.status === "draft");
    }
    list.sort((left, right) => {
      if (sort === "price-asc") return left.priceMinor - right.priceMinor;
      if (sort === "price-desc") return right.priceMinor - left.priceMinor;
      if (sort === "category") {
        return (
          left.categoryName.localeCompare(right.categoryName) || left.name.localeCompare(right.name)
        );
      }
      return left.name.localeCompare(right.name);
    });
    return list;
  }, [products, query, filter, sort]);

  return (
    <section className="bs-card p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="bs-kicker">Products</p>
          <h2 className="bs-display mt-1 text-2xl">What is on the menu</h2>
          <p className="mt-2 max-w-2xl text-sm text-[var(--bs-muted)]">
            Edit here, then publish when ready.{" "}
            <span className="font-medium text-[var(--bs-ink)]">In BOMI</span> is the product record;{" "}
            <span className="font-medium text-[var(--bs-ink)]">On storefront</span> means it is in the
            published catalogue customers can order from. Photos still need approval in Media library.
          </p>
        </div>
        <Link href={`/storefront/${storefrontId}/preview`} className="bs-btn bs-btn-light">
          See it live in preview
        </Link>
      </div>

      {products.length > 0 ? (
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="min-w-[12rem] flex-1">
            <label htmlFor="catalogue-search" className="bs-label">
              Search
            </label>
            <input
              id="catalogue-search"
              className="bs-input"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name or slug, e.g. wedding, bread"
            />
          </div>
          <div>
            <label htmlFor="catalogue-filter" className="bs-label">
              Show
            </label>
            <select
              id="catalogue-filter"
              className="bs-select"
              value={filter}
              onChange={(event) => setFilter(event.target.value as FilterKey)}
            >
              <option value="all">All products</option>
              <option value="on-storefront">On storefront only</option>
              <option value="not-on-storefront">Not on storefront</option>
              <option value="draft">Draft in BOMI only</option>
            </select>
          </div>
          <div>
            <label htmlFor="catalogue-sort" className="bs-label">
              Sort by
            </label>
            <select
              id="catalogue-sort"
              className="bs-select"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
            >
              <option value="name">Name (A–Z)</option>
              <option value="category">Category</option>
              <option value="price-asc">Price (low to high)</option>
              <option value="price-desc">Price (high to low)</option>
            </select>
          </div>
          <p className="text-xs text-[var(--bs-muted)] sm:mb-2">
            Showing {visible.length} of {products.length}
          </p>
        </div>
      ) : null}

      {products.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-[#d8cfc2] p-8 text-center">
          <p className="bs-display text-2xl">
            {existingWebsite
              ? "BOMI has not imported the website catalogue yet."
              : "Your menu starts with one dish."}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--bs-muted)]">
            {existingWebsite
              ? "Import from the website snapshot below, or add a product in the form under this list."
              : "Add a product below, or import a CSV with your whole menu. New products are saved as drafts until you publish."}
          </p>
          {existingWebsite && discoveryProductUrls.length ? (
            <p className="mx-auto mt-3 max-w-md text-xs text-[var(--bs-muted)]">
              Existing product addresses found: {discoveryProductUrls.slice(0, 6).join(", ")}
            </p>
          ) : null}
        </div>
      ) : visible.length === 0 ? (
        <p className="mt-5 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]">
          No products match this search or filter. Try clearing the search or choosing “All products”.
        </p>
      ) : (
        <div className="mt-5 grid gap-3">
          {visible.map((product) => {
            const image =
              product.images.find((entry) => entry.status === "approved") ??
              product.images.find((entry) => /^https?:\/\//i.test(entry.url)) ??
              product.images[0];
            const open = expandedIds.has(product.id);
            return (
              <article
                key={product.id}
                className="overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9]"
              >
                <div className="flex min-w-0 flex-col gap-3 p-3 sm:flex-row sm:items-start">
                  <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl bg-[#f2e4da] sm:w-28">
                    {image ? (
                      <ProductMediaThumb
                        mediaId={image.mediaId}
                        src={image.url}
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="grid h-full place-items-center text-xs text-[var(--bs-muted)]">
                        No image
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="bs-display break-words text-xl">{product.name}</h3>
                      <StatusPill tone={product.status === "active" ? "good" : "neutral"}>
                        {product.status === "active"
                          ? "Ready in BOMI"
                          : product.status === "draft"
                            ? "Draft in BOMI"
                            : product.status}
                      </StatusPill>
                      <StatusPill tone={product.publication === "published" ? "accent" : "warn"}>
                        {product.publication === "published" ? "On storefront" : "Not on storefront"}
                      </StatusPill>
                    </div>
                    <p className="mt-1 line-clamp-1 text-sm text-[var(--bs-muted)]">
                      {product.description || "No description yet."}
                    </p>
                    <p className="mt-2 text-xs text-[var(--bs-muted)]">{customerPhotoLine(product.images)}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--bs-muted)]">
                      <span>{product.categoryName}</span>
                      <span>
                        {product.variants.length} choice{product.variants.length === 1 ? "" : "s"}
                      </span>
                      <span>from ₦{Math.round(product.priceMinor / 100).toLocaleString("en-NG")}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col gap-2 sm:w-36">
                    <button
                      type="button"
                      className="bs-btn bs-btn-light text-xs"
                      onClick={() => toggleExpanded(product.id)}
                      aria-expanded={open}
                    >
                      {open ? "Collapse" : "Expand"}
                    </button>
                    {open ? (
                      <ProductActions
                        productId={product.id}
                        storefrontId={storefrontId}
                        priceListId={defaultPriceListId}
                        publicationStatus={product.publication}
                        productStatus={product.status}
                      />
                    ) : null}
                  </div>
                </div>
                {open ? (
                  <div className="border-t border-[var(--bs-line)] p-3 pt-4">
                    <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--bs-muted)]">
                          {product.availabilityStatus ? (
                            <span>
                              {representativeAvailabilityLabel(
                                product.availabilityStatus,
                                product.attributes,
                              )}
                            </span>
                          ) : null}
                          {product.websiteSlug ? (
                            <span>Website page /products/{product.websiteSlug}</span>
                          ) : null}
                        </div>
                        {product.images.length > 1 ? (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {product.images.map((entry, index) => (
                              <div
                                key={entry.mediaId}
                                className="h-12 w-12 overflow-hidden rounded-lg bg-[#f2e4da]"
                              >
                                <ProductMediaThumb
                                  mediaId={entry.mediaId}
                                  src={entry.url}
                                  alt={entry.altText || `${product.name} image ${index + 1}`}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            ))}
                          </div>
                        ) : null}
                        {product.variants.length > 0 ? (
                          <ul className="mt-2 grid gap-1 text-xs text-[var(--bs-muted)]">
                            {product.variants.map((variant) => (
                              <li key={variant.id}>
                                {variant.name}: ₦
                                {Math.round(variant.priceMinor / 100).toLocaleString("en-NG")}
                                {variant.availabilityStatus
                                  ? ` · ${representativeAvailabilityLabel(
                                      variant.availabilityStatus,
                                      product.attributes,
                                    )}`
                                  : ""}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        <ProductEditForm
                          productId={product.id}
                          name={product.name}
                          slug={product.slug}
                          description={product.description}
                          websiteSlug={product.websiteSlug}
                          categoryId={product.categoryId}
                          categories={categories}
                          attributes={product.attributes}
                          priceListId={defaultPriceListId}
                          variants={product.variants}
                        />
                        <ProductMediaManager
                          businessId={businessId}
                          productId={product.id}
                          productName={product.name}
                          images={product.images.map((entry) => ({
                            mediaId: entry.mediaId,
                            publicPath: entry.url,
                            altText: entry.altText,
                            status: entry.status,
                            position: entry.position,
                          }))}
                        />
                      </div>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
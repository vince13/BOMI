"use client";

import { useState } from "react";
import { StatusPill } from "./SetupPrimitives";
import { formatNaira, type DiscoveredWebsiteProduct } from "../../../lib/storefront-website-commerce";

export function ExistingWebsiteCommerceProductList({
  products,
}: {
  products: readonly DiscoveredWebsiteProduct[];
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  function toggle(slug: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  if (products.length === 0) return null;

  return (
    <div className="mt-5 grid gap-2">
      {products.map((product) => {
        const open = expanded.has(product.slug);
        return (
          <article
            key={product.slug}
            className="overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9]"
          >
            <button
              type="button"
              className="flex w-full min-w-0 gap-3 p-3 text-left sm:grid sm:grid-cols-[88px_minmax(0,1fr)_auto]"
              onClick={() => toggle(product.slug)}
              aria-expanded={open}
            >
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#f2e4da] sm:h-20 sm:w-full">
                {product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={product.imageUrl}
                    alt={product.imageAlt || product.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="grid h-full place-items-center text-xs text-[var(--bs-muted)]">No image</div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h3 className="bs-display break-words text-lg">{product.name}</h3>
                  <StatusPill tone="neutral">{product.categoryName || "Uncategorised"}</StatusPill>
                </div>
                <p className="mt-1 text-xs text-[var(--bs-muted)]">
                  {formatNaira(product.priceMinor)} · /products/{product.slug} · {product.images.length} image
                  {product.images.length === 1 ? "" : "s"}
                </p>
              </div>
              <span className="self-center text-xs font-semibold text-[var(--bs-accent)] sm:justify-self-end">
                {open ? "Collapse" : "Expand"}
              </span>
            </button>
            {open ? (
              <div className="border-t border-[var(--bs-line)] px-3 pb-3 pt-2 sm:pl-[calc(88px+1.5rem)]">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone="warn">{product.availability.replaceAll("-", " ")}</StatusPill>
                </div>
                <p className="mt-2 break-words text-sm text-[var(--bs-muted)]">
                  {product.description || product.shortDescription || "No description on the website."}
                </p>
                <p className="mt-2 break-words text-xs text-[var(--bs-muted)] [overflow-wrap:anywhere]">
                  {product.availabilityNote || product.availabilityStatus.replaceAll("_", " ")} ·{" "}
                  {product.images.length} image{product.images.length === 1 ? "" : "s"} retained from the existing
                  website
                </p>
                {product.images.length > 1 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {product.images.map((image) => (
                      <div key={image.url} className="h-12 w-12 overflow-hidden rounded-lg bg-[#f2e4da]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={image.url} alt={image.alt || product.name} className="h-full w-full object-cover" />
                      </div>
                    ))}
                  </div>
                ) : null}
                <ul className="mt-2 grid gap-1 text-xs text-[var(--bs-muted)]">
                  {product.variants.map((variant) => (
                    <li key={variant.sku}>
                      {variant.name}: {formatNaira(variant.priceMinor)}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
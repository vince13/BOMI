import { StatusPill } from "./SetupPrimitives";
import {
  formatNaira,
  sanitizeDiscoveredHours,
  type DiscoveredWebsiteCommerce,
} from "../../../lib/storefront-website-commerce";

export function ExistingWebsiteCommerceReview({
  commerce,
  imported,
  bare = false,
}: {
  commerce: DiscoveredWebsiteCommerce;
  imported: boolean;
  bare?: boolean;
}) {
  const hoursNote = sanitizeDiscoveredHours(commerce.hoursNote);

  const body = (
    <>
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        {!bare ? (
          <div className="min-w-0 max-w-full">
            <p className="bs-kicker">Existing website commerce</p>
            <h2 className="bs-display mt-1 text-2xl">What the current website already has.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
              These values come from the existing website. Import them into BOMI as drafts, then change
              any field you need. Unchanged values stay visible here and on the website. Importing does
              not publish the catalogue or alter the customer website.
            </p>
          </div>
        ) : null}
        <div className="flex min-w-0 flex-wrap gap-2">
          <StatusPill tone="neutral">{commerce.products.length} products</StatusPill>
          <StatusPill tone="neutral">{commerce.fulfilment.length} fulfilment options</StatusPill>
          <StatusPill tone={commerce.publicationState === "published" ? "accent" : "warn"}>
            Website {commerce.publicationState}
          </StatusPill>
          <StatusPill tone={imported ? "good" : "warn"}>
            {imported ? "Imported as drafts" : "Not imported yet"}
          </StatusPill>
        </div>
      </div>

      {commerce.products.length > 0 ? (
        <div className="mt-5 grid gap-3">
          {commerce.products.map((product) => (
            <article
              key={product.slug}
              className="grid min-w-0 gap-3 overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9] p-3 sm:grid-cols-[88px_minmax(0,1fr)]"
            >
              <div className="h-20 overflow-hidden rounded-xl bg-[#f2e4da]">
                {product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.imageUrl} alt={product.imageAlt || product.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full place-items-center text-xs text-[var(--bs-muted)]">No image</div>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h3 className="bs-display break-words text-xl">{product.name}</h3>
                  <StatusPill tone="neutral">{product.categoryName || "Uncategorised"}</StatusPill>
                  <StatusPill tone="warn">{product.availability.replaceAll("-", " ")}</StatusPill>
                </div>
                <p className="mt-1 break-words text-sm text-[var(--bs-muted)]">
                  {product.description || product.shortDescription || "No description on the website."}
                </p>
                <p className="mt-2 break-words text-xs text-[var(--bs-muted)] [overflow-wrap:anywhere]">
                  Website page /products/{product.slug} · Base {formatNaira(product.priceMinor)} ·{" "}
                  {product.availabilityNote || product.availabilityStatus.replaceAll("_", " ")} ·{" "}
                  {product.images.length} image{product.images.length === 1 ? "" : "s"} retained from the
                  existing website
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
            </article>
          ))}
        </div>
      ) : (
        <p className="mt-5 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
          No website products were found on the current pages or catalogue payload.
        </p>
      )}

      <div className="mt-5 grid min-w-0 gap-3 lg:grid-cols-2">
        <article className="min-w-0 overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4">
          <p className="text-sm font-semibold">Delivery, collection and hours</p>
          <p className="mt-2 break-words text-sm text-[var(--bs-muted)]">
            Hours: {hoursNote || "Not stated on the website."}
          </p>
          <ul className="mt-2 grid gap-1 text-sm text-[var(--bs-muted)]">
            {commerce.fulfilment.map((option) => (
              <li key={option.id} className="min-w-0 break-words">
                {option.name}: {formatNaira(option.chargeMinor)} · {option.estimatedTime || option.description}
              </li>
            ))}
          </ul>
        </article>
        <article className="min-w-0 overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4">
          <p className="text-sm font-semibold">Current website policies</p>
          <ul className="mt-2 grid gap-1 text-sm text-[var(--bs-muted)]">
            {commerce.policies.map((policy) => (
              <li key={policy.url} className="min-w-0 break-words">
                {policy.title.replace(/&amp;/g, "&")} · {policy.draft ? "draft" : "published"} ·{" "}
                <span className="break-all">{policy.url}</span>
              </li>
            ))}
          </ul>
        </article>
      </div>
    </>
  );

  if (bare) return body;
  return (
    <section className="bs-card overflow-hidden p-5 sm:p-6">
      {body}
    </section>
  );
}

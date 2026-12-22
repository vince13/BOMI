import { StatusPill } from "./SetupPrimitives";
import { ExistingWebsiteCommerceProductList } from "./ExistingWebsiteCommerceProductList";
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
        <ExistingWebsiteCommerceProductList products={commerce.products} />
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

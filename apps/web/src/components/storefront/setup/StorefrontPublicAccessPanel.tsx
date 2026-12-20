import Link from "next/link";

type Props = {
  storefrontId: string;
  slug: string;
  publicationState: string;
  websiteHostname?: string | null;
};

/**
 * Owner-facing guidance for authenticated preview vs the customer website.
 * Does not bypass signing, tenant boundaries, or payment activation.
 */
export function StorefrontPublicAccessPanel({
  storefrontId,
  slug,
  publicationState,
  websiteHostname,
}: Props) {
  const published = publicationState === "published";
  const websiteUrl = websiteHostname ? `https://${websiteHostname}` : null;
  return (
    <section className="bs-card p-5 sm:p-6" aria-labelledby="storefront-public-access-heading">
      <p className="bs-kicker">Inspect as a customer</p>
      <h2 id="storefront-public-access-heading" className="bs-display mt-1 text-2xl">
        Preview and customer website
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
        <strong>Authenticated preview</strong> shows the draft catalogue inside BOMI. Customers do
        not use this preview to order. After publication, customers use the existing business
        website. Payments stay off.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/storefront/${storefrontId}/preview`} className="bs-btn bs-btn-primary">
          Open authenticated preview
        </Link>
        {websiteUrl ? (
          <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="bs-btn bs-btn-light">
            Open customer website
          </a>
        ) : null}
      </div>
      {!published ? (
        <p className="mt-3 text-sm text-[var(--bs-muted)]">
          This storefront is not published yet. The customer website will keep showing that the
          catalogue is unavailable, and it will not fall back to demonstration products.
        </p>
      ) : (
        <p className="mt-3 text-sm text-[var(--bs-muted)]">
          The storefront is published. Confirm the customer website shows the approved catalogue
          before inviting real orders.
        </p>
      )}
      {websiteUrl ? (
        <p className="mt-2 text-xs text-[var(--bs-muted)]">Customer website: {websiteUrl}</p>
      ) : (
        <p className="mt-2 text-xs text-[var(--bs-muted)]">
          No website hostname is recorded yet. Catalogue slug: {slug}.
        </p>
      )}
    </section>
  );
}

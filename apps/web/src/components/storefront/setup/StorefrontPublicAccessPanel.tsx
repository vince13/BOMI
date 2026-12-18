import Link from "next/link";

type Props = {
  storefrontId: string;
  slug: string;
  publicationState: string;
};

/**
 * Owner-facing guidance for authenticated preview vs configured public template route.
 * Does not bypass signing, tenant boundaries, or payment activation.
 */
export function StorefrontPublicAccessPanel({ storefrontId, slug, publicationState }: Props) {
  const publicPath = slug ? `/store/${encodeURIComponent(slug)}` : null;
  const published = publicationState === "published";
  return (
    <section className="bs-card p-5 sm:p-6" aria-labelledby="storefront-public-access-heading">
      <p className="bs-kicker">Inspect as a customer</p>
      <h2 id="storefront-public-access-heading" className="bs-display mt-1 text-2xl">
        Preview and public URL
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
        <strong>Authenticated preview</strong> renders your catalogue inside BOMI (no live payment
        provider required). The <strong>public template</strong> at{" "}
        <code className="text-xs">/store/&lt;slug&gt;</code> only serves the storefront whose slug
        matches server configuration (<code className="text-xs">STOREFRONT_TEMPLATE_SLUG</code>
        ), with signed API credentials — it is not automatically every published slug on hosted
        deployments.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/storefront/${storefrontId}/preview`} className="bs-btn bs-btn-primary">
          Open authenticated preview
        </Link>
        {publicPath ? (
          <Link href={publicPath} target="_blank" rel="noopener noreferrer" className="bs-btn bs-btn-light">
            Try public route ({slug})
          </Link>
        ) : null}
      </div>
      {!published ? (
        <p className="mt-3 text-sm text-[var(--bs-muted)]">
          This storefront is not published yet. Customers should not rely on the public route until
          you publish and platform template env is configured.
        </p>
      ) : null}
      {publicPath ? (
        <p className="mt-2 text-xs text-[var(--bs-muted)]">
          Public path:{" "}
          <code className="rounded bg-[var(--bs-surface)] px-1.5 py-0.5">{publicPath}</code>
          {" — "}
          if you see &quot;not connected yet&quot;, template signing env or Render credentials are
          missing (operations task, not a business-user setting).
        </p>
      ) : null}
    </section>
  );
}
import Link from "next/link";
import { loadStorefrontWorkspace } from "../../../../../lib/storefront-workspace.server";
import { StorefrontContentForm } from "../../../../../components/storefront/setup/StorefrontContentForm";
import { StatusPill } from "../../../../../components/storefront/setup/SetupPrimitives";

export const dynamic = "force-dynamic";

export default async function StorefrontAppearancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await loadStorefrontWorkspace(id);
  if (!result.ok) {
    return (
      <section className="bs-card p-8 text-center">
        <h2 className="bs-display text-3xl">Appearance unavailable.</h2>
        <p className="mt-3 text-sm text-[var(--bs-muted)]">{result.message}</p>
        <Link href="/storefront" className="bs-btn bs-btn-primary mt-5">
          Back to storefronts
        </Link>
      </section>
    );
  }
  const { storefront, preview } = result.workspace;
  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="grid gap-6">
        <section className="bs-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="bs-kicker">Template</p>
              <h2 className="bs-display mt-1 text-3xl">Editorial Warm.</h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--bs-muted)]">
                A reusable, structured storefront template. Your brand colours, imagery and story
                shape the identity, while the layout stays coherent and premium across businesses.
              </p>
            </div>
            <StatusPill tone="accent">Included</StatusPill>
          </div>
          <div className="mt-4 grid gap-2 text-xs text-[var(--bs-muted)] sm:grid-cols-3">
            <span>• Structured homepage sections</span>
            <span>• Mobile-first shopping bag</span>
            <span>• Delivery and collection details</span>
            <span>• Policy and consent links</span>
            <span>• Accessible contrast and controls</span>
            <span>• No page-builder complexity</span>
          </div>
        </section>
        <StorefrontContentForm
          storefrontId={storefront.id}
          name={storefront.name}
          publicConfig={storefront.publicConfig}
          mode="appearance"
        />
      </div>

      <aside className="grid h-fit gap-4 lg:sticky lg:top-24">
        <section className="bs-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--bs-line)] px-4 py-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--bs-muted)]">
              Live look
            </span>
            <Link
              href={`/storefront/${storefront.id}/preview`}
              className="text-xs font-semibold text-[var(--bs-accent)]"
            >
              Open full preview →
            </Link>
          </div>
          <div
            className="sf-root p-5"
            style={{ "--sf-accent": preview.brand.accent } as React.CSSProperties}
          >
            <p className="sf-eyebrow">{preview.brand.name}</p>
            <h3 className="sf-display mt-2 text-4xl">{preview.brand.heroTitle}</h3>
            <p className="mt-3 text-sm leading-relaxed text-[var(--sf-muted)]">
              {preview.brand.heroBody}
            </p>
            <div className="mt-4 flex items-center gap-2">
              <span
                className="h-8 w-8 rounded-full"
                style={{ background: preview.brand.accent }}
                aria-hidden
              />
              <span className="text-xs text-[var(--sf-muted)]">{preview.brand.accent}</span>
            </div>
            <div className="mt-5 overflow-hidden rounded-2xl bg-[var(--sf-accent-soft)]">
              {preview.brand.heroImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.brand.heroImage} alt="" className="h-44 w-full object-cover" />
              ) : (
                <div className="grid h-44 place-items-center text-xs text-[var(--sf-muted)]">
                  Add a hero image URL
                </div>
              )}
            </div>
          </div>
        </section>
      </aside>
    </div>
  );
}

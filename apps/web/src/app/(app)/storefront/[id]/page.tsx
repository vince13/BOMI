import Link from "next/link";
import { loadStorefrontWorkspace } from "../../../../lib/storefront-workspace.server";
import {
  Checklist,
  CompletionRing,
  StatusPill,
} from "../../../../components/storefront/setup/SetupPrimitives";
import { StorefrontContentForm } from "../../../../components/storefront/setup/StorefrontContentForm";
import { PublishControls } from "../../../../components/storefront/setup/PublishControls";
import { PolicyForm } from "../../../../components/storefront/setup/PolicyForm";
import { StorefrontPublicAccessPanel } from "../../../../components/storefront/setup/StorefrontPublicAccessPanel";

export const dynamic = "force-dynamic";

export default async function StorefrontOverviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await loadStorefrontWorkspace(id);
  if (!result.ok) {
    return (
      <section className="bs-card p-8 text-center">
        <h2 className="bs-display text-3xl">This storefront is not available.</h2>
        <p className="mt-3 text-sm text-[var(--bs-muted)]">{result.message}</p>
        <Link href="/storefront" className="bs-btn bs-btn-primary mt-5">
          Back to storefronts
        </Link>
      </section>
    );
  }
  const { workspace } = result;
  const { storefront, checklist } = workspace;
  const nextStep = checklist.find((step) => !step.complete);
  const preview = workspace.preview;
  return (
    <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
      <aside className="grid h-fit gap-4 lg:sticky lg:top-24">
        <section className="bs-card p-5">
          <CompletionRing steps={checklist} />
          <div className="mt-5 border-t border-[var(--bs-line)] pt-4">
            <Checklist steps={checklist} />
          </div>
        </section>
        <section className="bs-card overflow-hidden">
          <div className="h-32 overflow-hidden bg-[#f2e4da]">
            {preview.brand.heroImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview.brand.heroImage} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full place-items-center text-sm text-[var(--bs-muted)]">
                Add a hero image in Appearance
              </div>
            )}
          </div>
          <div className="p-4">
            <p className="bs-kicker">Customer preview</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--bs-muted)]">
              {preview.products.length}{" "}
              {preview.products.length === 1 ? "product" : "products"} ·{" "}
              {preview.brand.tagline}
            </p>
            <Link
              href={`/storefront/${storefront.id}/preview`}
              className="bs-btn bs-btn-primary mt-3 w-full"
            >
              Open preview
            </Link>
          </div>
        </section>
      </aside>

      <div className="grid gap-6">
        {nextStep ? (
          <section className="bs-card-raised flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div>
              <div className="flex items-center gap-2">
                <StatusPill tone="accent">Next step</StatusPill>
                <span className="text-xs text-[var(--bs-muted)]">Guided setup</span>
              </div>
              <h2 className="bs-display mt-2 text-2xl">{nextStep.title}</h2>
              <p className="mt-1 max-w-xl text-sm text-[var(--bs-muted)]">{nextStep.description}</p>
            </div>
            <Link href={nextStep.href} className="bs-btn bs-btn-accent px-5 py-3">
              Continue setup
            </Link>
          </section>
        ) : (
          <section className="bs-card-raised flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div>
              <StatusPill tone="good">Everything is ready</StatusPill>
              <h2 className="bs-display mt-2 text-2xl">Time to open the doors.</h2>
              <p className="mt-1 text-sm text-[var(--bs-muted)]">
                Review the storefront, then publish when you are happy.
              </p>
            </div>
            <Link href={`/storefront/${storefront.id}/preview`} className="bs-btn bs-btn-accent">
              Review preview
            </Link>
          </section>
        )}

        <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
          <StorefrontContentForm
            storefrontId={storefront.id}
            name={storefront.name}
            publicConfig={storefront.publicConfig}
            mode="identity"
          />
          <PublishControls
            storefrontId={storefront.id}
            status={storefront.status}
            publicationState={storefront.publicationState}
            checklist={checklist}
          />
        </div>

        <StorefrontPublicAccessPanel
          storefrontId={storefront.id}
          slug={storefront.slug}
          publicationState={storefront.publicationState}
          websiteHostname={
            storefront.domains.find((domain) => domain.isPrimary)?.hostname ??
            storefront.domains[0]?.hostname ??
            null
          }
        />

        <PolicyForm businessId={storefront.businessId} policies={workspace.policies} />

        {workspace.unavailable ? (
          <p className="rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-xs text-[#7a4a12]">
            Some workspace data could not be loaded. Refresh after checking your permissions and API
            connection; nothing is inferred as complete.
          </p>
        ) : null}
      </div>
    </div>
  );
}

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
import { ExistingWebsiteConnectionPanel } from "../../../../components/storefront/setup/ExistingWebsiteConnectionPanel";
import { PersistOnboardingRoute } from "../../../../components/storefront/setup/PersistOnboardingRoute";
import { ReuseDiscoveredIdentity } from "../../../../components/storefront/setup/ReuseDiscoveredIdentity";
import { ConfirmExistingWebsiteUrl } from "../../../../components/storefront/setup/ConfirmExistingWebsiteUrl";
import { ExistingWebsiteCommerceReview } from "../../../../components/storefront/setup/ExistingWebsiteCommerceReview";
import { emptyWebsiteCommerce } from "../../../../lib/storefront-website-commerce";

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
  const existing = workspace.onboardingRoute === "existing_website";
  const publishedCount = workspace.catalogue.filter((item) => item.status === "published").length;
  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <PersistOnboardingRoute
        storefrontId={storefront.id}
        publicConfig={storefront.publicConfig}
        route={workspace.onboardingRoute}
        websiteUrl={workspace.existingWebsiteUrl}
      />
      <aside className="grid h-fit min-w-0 gap-4 lg:sticky lg:top-24">
        <section className="bs-card p-5">
          <p className="bs-kicker mb-3">
            {existing ? "Existing website connection" : "New website setup"}
          </p>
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
              <div className="grid h-full place-items-center px-4 text-center text-sm text-[var(--bs-muted)]">
                {existing
                  ? "The existing website keeps its own photographs and homepage."
                  : "Add a hero image in Appearance"}
              </div>
            )}
          </div>
          <div className="p-4">
            <p className="bs-kicker">{existing ? "Commerce preview" : "Customer preview"}</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--bs-muted)]">
              {preview.products.length}{" "}
              {preview.products.length === 1 ? "product" : "products"} ·{" "}
              {existing
                ? "BOMI catalogue only. The customer website presentation stays on the existing site."
                : preview.brand.tagline}
            </p>
            {existing && workspace.existingWebsiteUrl ? (
              <a
                href={workspace.existingWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bs-btn bs-btn-primary mt-3 w-full"
              >
                Open existing website
              </a>
            ) : (
              <Link
                href={`/storefront/${storefront.id}/preview`}
                className="bs-btn bs-btn-primary mt-3 w-full"
              >
                Open preview
              </Link>
            )}
          </div>
        </section>
      </aside>

      <div className="grid min-w-0 gap-6">
        {existing && workspace.existingWebsiteUrl ? (
          <ExistingWebsiteConnectionPanel
            storefrontName={storefront.name}
            websiteUrl={workspace.existingWebsiteUrl}
            publicationState={storefront.publicationState}
            credentialsActive={workspace.credentialsActive}
            publicConfig={storefront.publicConfig}
            discovery={workspace.discovery}
            productCount={workspace.products.length}
            publishedCount={publishedCount}
          />
        ) : null}

        {existing && !workspace.existingWebsiteUrl ? (
          <ConfirmExistingWebsiteUrl
            storefrontId={storefront.id}
            publicConfig={storefront.publicConfig}
          />
        ) : null}

        {existing ? (
          <ExistingWebsiteCommerceReview
            commerce={workspace.discovery?.commerce ?? emptyWebsiteCommerce()}
            imported={workspace.products.some(
              (product) => product.attributes.importedFromExistingWebsite === true,
            )}
          />
        ) : null}

        {existing ? (
          <ReuseDiscoveredIdentity
            storefrontId={storefront.id}
            name={storefront.name}
            publicConfig={storefront.publicConfig}
            discovered={
              workspace.discovery
                ? {
                    businessName: workspace.discovery.businessName,
                    contactEmail: workspace.discovery.contactEmail,
                    contactPhone: workspace.discovery.contactPhone,
                    address: workspace.discovery.address,
                    tagline: workspace.discovery.tagline,
                    description: workspace.discovery.description,
                  }
                : null
            }
          />
        ) : null}

        {nextStep ? (
          <section className="bs-card-raised flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div>
              <div className="flex items-center gap-2">
                <StatusPill tone="accent">Next step</StatusPill>
                <span className="text-xs text-[var(--bs-muted)]">
                  {existing ? "Commerce connection" : "Guided setup"}
                </span>
              </div>
              <h2 className="bs-display mt-2 text-2xl">{nextStep.title}</h2>
              <p className="mt-1 max-w-xl text-sm text-[var(--bs-muted)]">{nextStep.description}</p>
            </div>
            <Link href={nextStep.href} className="bs-btn bs-btn-accent px-5 py-3">
              {existing ? "Continue connection" : "Continue setup"}
            </Link>
          </section>
        ) : (
          <section className="bs-card-raised flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div>
              <StatusPill tone="good">Everything is ready</StatusPill>
              <h2 className="bs-display mt-2 text-2xl">
                {existing ? "Ready for publication approval." : "Time to open the doors."}
              </h2>
              <p className="mt-1 text-sm text-[var(--bs-muted)]">
                {existing
                  ? "Review the existing website and the BOMI catalogue, then publish commerce only after the business approves."
                  : "Review the storefront, then publish when you are happy."}
              </p>
            </div>
            {existing && workspace.existingWebsiteUrl ? (
              <a
                href={workspace.existingWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bs-btn bs-btn-accent"
              >
                Open existing website
              </a>
            ) : (
              <Link href={`/storefront/${storefront.id}/preview`} className="bs-btn bs-btn-accent">
                Review preview
              </Link>
            )}
          </section>
        )}

        <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <StorefrontContentForm
            storefrontId={storefront.id}
            name={storefront.name}
            publicConfig={storefront.publicConfig}
            mode="identity"
            onboardingRoute={workspace.onboardingRoute}
          />
          <PublishControls
            storefrontId={storefront.id}
            status={storefront.status}
            publicationState={storefront.publicationState}
            checklist={checklist}
            onboardingRoute={workspace.onboardingRoute}
          />
        </div>

        <div id="commerce-catalogue">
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
        </div>

        <PolicyForm
          businessId={storefront.businessId}
          policies={workspace.policies}
          discoveredPolicies={workspace.discovery?.commerce.policies ?? []}
        />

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

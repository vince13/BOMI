import Link from "next/link";
import { listStorefronts } from "../../../lib/storefront-workspace.server";
import { listNodesDetailed, listPermissions } from "../../../lib/organisation.server";
import { CreateStorefrontForm } from "../../../components/storefront/setup/CreateStorefrontForm";
import { ModuleIntelligencePanel } from "../../../components/intelligence/ModuleIntelligencePanel";
import { StatusPill } from "../../../components/storefront/setup/SetupPrimitives";
import {
  existingWebsiteUrl,
  resolveWebsiteOnboardingRoute,
} from "../../../lib/storefront-onboarding-route";

export const dynamic = "force-dynamic";

export default async function StorefrontDashboardPage() {
  const [storefronts, nodes, permissions] = await Promise.all([
    listStorefronts(),
    listNodesDetailed(),
    listPermissions(),
  ]);
  const list = storefronts.ok ? storefronts.data : [];
  const permissionList = permissions.ok ? permissions.data : [];
  const published = list.filter((item) => item.publicationState === "published").length;
  const drafts = list.length - published;
  return (
    <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <section className="relative overflow-hidden rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-10">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[#f2e4da] blur-2xl" />
          <div className="relative grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-ends">
            <div>
              <p className="bs-kicker">BOMI Commerce</p>
              <h1 className="bs-display mt-3 max-w-xl text-5xl sm:text-6xl">
                Your storefront, beautifully ready.
              </h1>
              <p className="mt-5 max-w-lg text-base leading-relaxed text-[var(--bs-muted)]">
                Create a BOMI website if the business does not already have one, or connect an
                established customer website and add commerce without rebuilding it.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                {list.length === 0 ? (
                  <a href="#create-storefront" className="bs-btn bs-btn-accent px-5 py-3">
                    Choose how to start
                  </a>
                ) : (
                  <a href="#existing-storefronts" className="bs-btn bs-btn-accent px-5 py-3">
                    Continue existing setup
                  </a>
                )}
                {list.length === 0 ? (
                  <Link
                    href="/store/demo"
                    target="_blank"
                    className="bs-btn bs-btn-light px-5 py-3"
                  >
                    View the template
                  </Link>
                ) : null}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 self-end">
              {[
                { label: "Storefronts", value: list.length },
                { label: "Published", value: published },
                { label: "In setup", value: drafts },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-[var(--bs-line)] bg-white/75 p-4"
                >
                  <p className="text-3xl font-semibold tracking-tight">{stat.value}</p>
                  <p className="mt-1 text-xs text-[var(--bs-muted)]">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <ModuleIntelligencePanel
          moduleKey="commerce"
          nodes={nodes.nodes}
          permissions={permissionList}
        />

        {!storefronts.ok ? (
          <p
            role="alert"
            className="mt-6 rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
          >
            Storefronts could not be loaded: {storefronts.message}
          </p>
        ) : null}

        {list.length > 0 ? (
          <section id="existing-storefronts" className="mt-10">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="bs-kicker">Your shops</p>
                <h2 className="bs-display mt-1 text-3xl">Pick up where you left off.</h2>
              </div>
              <p className="max-w-sm text-right text-xs text-[var(--bs-muted)]">
                Use the existing storefront. Do not create a second shop for the same business.
              </p>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {list.map((storefront) => {
                const route = resolveWebsiteOnboardingRoute(storefront);
                const websiteUrl = existingWebsiteUrl(storefront);
                const heroImage =
                  typeof storefront.publicConfig.heroImage === "string"
                    ? storefront.publicConfig.heroImage
                    : "";
                const tagline =
                  typeof storefront.publicConfig.tagline === "string"
                    ? storefront.publicConfig.tagline
                    : route === "existing_website"
                      ? "Existing website retained. Commerce setup continues here."
                      : "Tagline not set yet.";
                return (
                  <article key={storefront.id} className="bs-card overflow-hidden">
                    <div className="relative h-36 overflow-hidden bg-[#f2e4da]">
                      {heroImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={heroImage} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="grid h-full place-items-center bg-[linear-gradient(135deg,#f2e4da,#e7c8b5)] text-[var(--bs-muted)]">
                          <span className="bs-display text-3xl text-[var(--bs-ink)]/40">
                            {storefront.name}
                          </span>
                        </div>
                      )}
                      <div className="absolute left-4 top-4 flex gap-2">
                        <StatusPill tone={storefront.status === "active" ? "good" : "neutral"}>
                          {storefront.status === "active" ? "Active" : storefront.status}
                        </StatusPill>
                        <StatusPill
                          tone={storefront.publicationState === "published" ? "accent" : "warn"}
                        >
                          {storefront.publicationState === "published"
                            ? "Published"
                            : "Not published"}
                        </StatusPill>
                        {route === "existing_website" ? (
                          <StatusPill tone="accent">Existing website</StatusPill>
                        ) : (
                          <StatusPill tone="neutral">New website</StatusPill>
                        )}
                      </div>
                    </div>
                    <div className="p-5">
                      <p className="bs-kicker">{storefront.businessName}</p>
                      <h3 className="bs-display mt-1 text-2xl">{storefront.name}</h3>
                      <p className="mt-2 line-clamp-2 text-sm text-[var(--bs-muted)]">{tagline}</p>
                      {route === "existing_website" && websiteUrl ? (
                        <p className="mt-2 text-xs text-[var(--bs-muted)]">
                          Customer website: {websiteUrl.replace(/^https:\/\//, "")}
                        </p>
                      ) : null}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Link
                          href={`/storefront/${storefront.id}`}
                          className="bs-btn bs-btn-primary"
                        >
                          {route === "existing_website" ? "Continue connection" : "Continue setup"}
                        </Link>
                        <Link
                          href={`/storefront/${storefront.id}/catalogue`}
                          className="bs-btn bs-btn-light"
                        >
                          Catalogue
                        </Link>
                        {route === "existing_website" && websiteUrl ? (
                          <a
                            href={websiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bs-btn bs-btn-light"
                          >
                            Open website
                          </a>
                        ) : (
                          <Link
                            href={`/storefront/${storefront.id}/preview`}
                            className="bs-btn bs-btn-light"
                          >
                            Preview
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {list.length === 0 ? (
          <section id="create-storefront" className="mt-12 scroll-mt-8">
            <CreateStorefrontForm nodes={nodes.nodes} />
          </section>
        ) : (
          <p className="mt-10 text-sm text-[var(--bs-muted)]">
            A storefront already exists for this business. Continue setup from the card above
            instead of creating another storefront.
          </p>
        )}
      </div>
    </main>
  );
}

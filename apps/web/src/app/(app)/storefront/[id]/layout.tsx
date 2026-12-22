import Link from "next/link";
import { apiGet } from "../../../../lib/api.server";
import { StorefrontSubNav } from "../../../../components/storefront/setup/StorefrontSubNav";
import { StatusPill } from "../../../../components/storefront/setup/SetupPrimitives";
import {
  existingWebsiteUrl,
  resolveWebsiteOnboardingRoute,
} from "../../../../lib/storefront-onboarding-route";

export const dynamic = "force-dynamic";

export default async function StorefrontWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const storefront = await apiGet<{
    name: string;
    businessName: string;
    status: string;
    publicationState: string;
    slug: string;
    publicConfig?: Record<string, unknown>;
    domains?: Array<{ hostname: string; isPrimary: boolean; status: string }>;
  }>(`/api/v1/commerce/storefronts/${encodeURIComponent(id)}`);
  const info = storefront.ok ? storefront.data : null;
  const identity = info
    ? {
        name: info.name,
        slug: info.slug,
        publicConfig: info.publicConfig ?? {},
        domains: info.domains ?? [],
      }
    : null;
  const route = identity ? resolveWebsiteOnboardingRoute(identity) : "new_website";
  const websiteUrl = identity ? existingWebsiteUrl(identity) : null;
  const existing = route === "existing_website";
  return (
    <div className="bs-shell -mx-4 min-h-screen max-w-[100vw] overflow-x-hidden bg-[#f7f3ec] px-4 pb-16 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto min-w-0 max-w-6xl">
        <div className="sticky top-0 z-20 -mx-4 border-b border-[var(--bs-line)] bg-[#f7f3ec]/95 px-4 pb-3 pt-5 shadow-[0_8px_24px_-16px_rgba(35,24,18,0.35)] backdrop-blur-sm sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <Link
                href="/storefront"
                className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-[var(--bs-muted)] hover:text-[var(--bs-accent)]"
              >
                <span aria-hidden>←</span> All storefronts
              </Link>
              <p className="bs-kicker mt-4">
                {existing ? "Existing website connected" : (info?.businessName ?? "Storefront setup")}
              </p>
              <h1 className="bs-display mt-1 break-words text-3xl sm:text-5xl">{info?.name ?? "Storefront"}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {info ? (
                  <>
                    <StatusPill tone={info.status === "active" ? "good" : "neutral"}>
                      {info.status === "active" ? "Active" : info.status}
                    </StatusPill>
                    <StatusPill tone={info.publicationState === "published" ? "accent" : "warn"}>
                      {info.publicationState === "published" ? "Published" : "Not published"}
                    </StatusPill>
                    {existing ? <StatusPill tone="accent">Existing website</StatusPill> : null}
                    <span className="text-xs text-[var(--bs-muted)]">
                      {info.domains?.find((domain) => domain.isPrimary)?.hostname ?? `/store/${info.slug}`}
                    </span>
                  </>
                ) : (
                  <StatusPill tone="warn">Setup workspace</StatusPill>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {existing && websiteUrl ? (
                <>
                  <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="bs-btn bs-btn-light">
                    Open existing website
                  </a>
                  <Link href={`/storefront/${id}/preview`} className="bs-btn bs-btn-primary">
                    Review commerce preview
                  </Link>
                </>
              ) : (
                <>
                  <Link href={`/storefront/${id}/preview`} className="bs-btn bs-btn-light">
                    Preview storefront
                  </Link>
                  <Link href={`/storefront/${id}/preview`} className="bs-btn bs-btn-primary">
                    Review draft preview
                  </Link>
                </>
              )}
            </div>
          </div>
          <div className="mt-6 pb-1">
            <StorefrontSubNav storefrontId={id} onboardingRoute={route} />
          </div>
        </div>
        <div className="mt-7 min-w-0 max-w-full">{children}</div>
      </div>
    </div>
  );
}

import Link from "next/link";
import { apiGet } from "../../../../lib/api.server";
import { StorefrontSubNav } from "../../../../components/storefront/setup/StorefrontSubNav";
import { StatusPill } from "../../../../components/storefront/setup/SetupPrimitives";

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
    domains?: Array<{ hostname: string; isPrimary: boolean; status: string }>;
  }>(`/api/v1/commerce/storefronts/${encodeURIComponent(id)}`);
  const info = storefront.ok ? storefront.data : null;
  return (
    <div className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link
              href="/storefront"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--bs-muted)] hover:text-[var(--bs-accent)]"
            >
              <span aria-hidden>←</span> All storefronts
            </Link>
            <p className="bs-kicker mt-4">{info?.businessName ?? "Storefront setup"}</p>
            <h1 className="bs-display mt-1 text-4xl sm:text-5xl">{info?.name ?? "Storefront"}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {info ? (
                <>
                  <StatusPill tone={info.status === "active" ? "good" : "neutral"}>
                    {info.status === "active" ? "Active" : info.status}
                  </StatusPill>
                  <StatusPill tone={info.publicationState === "published" ? "accent" : "warn"}>
                    {info.publicationState === "published" ? "Published" : "Not published"}
                  </StatusPill>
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
            <Link href={`/storefront/${id}/preview`} className="bs-btn bs-btn-light">
              Preview storefront
            </Link>
            <Link href={`/storefront/${id}/preview`} className="bs-btn bs-btn-primary">
              Review draft preview
            </Link>
          </div>
        </div>
        <div className="mt-6 border-b border-[var(--bs-line)] pb-1">
          <StorefrontSubNav storefrontId={id} />
        </div>
        <div className="mt-7">{children}</div>
      </div>
    </div>
  );
}

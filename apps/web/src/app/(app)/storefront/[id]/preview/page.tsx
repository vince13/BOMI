import Link from "next/link";
import { Suspense } from "react";
import { loadStorefrontWorkspace } from "../../../../../lib/storefront-workspace.server";
import { StorefrontExperience } from "../../../../../components/storefront/template/StorefrontExperience";
import { StorefrontPreviewFrame } from "../../../../../components/storefront/setup/StorefrontPreviewFrame";

export const dynamic = "force-dynamic";

export default async function StorefrontPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await loadStorefrontWorkspace(id);
  if (!result.ok) {
    return (
      <section className="bs-card p-8 text-center">
        <h2 className="bs-display text-3xl">Preview unavailable.</h2>
        <p className="mt-3 text-sm text-[var(--bs-muted)]">{result.message}</p>
        <Link href="/storefront" className="bs-btn bs-btn-primary mt-5">
          Back to storefronts
        </Link>
      </section>
    );
  }
  const existing = result.workspace.onboardingRoute === "existing_website";
  return (
    <div className="grid min-w-0 max-w-full gap-4">
      {existing ? (
        <section className="bs-card min-w-0 max-w-full p-5">
          <p className="bs-kicker">Existing website retained</p>
          <h2 className="bs-display mt-1 break-words text-2xl">This preview is BOMI commerce, not the customer website.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
            Customers continue to use the established website. Use this preview to inspect the
            unpublished BOMI catalogue. Do not treat this template as a replacement homepage.
          </p>
          {result.workspace.existingWebsiteUrl ? (
            <a
              href={result.workspace.existingWebsiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bs-btn bs-btn-primary mt-4"
            >
              Open existing website
            </a>
          ) : null}
        </section>
      ) : null}
      <StorefrontPreviewFrame>
        <Suspense fallback={<div className="min-h-[600px] bg-[#f7f3ec]" />}>
          <StorefrontExperience data={result.workspace.preview} preview />
        </Suspense>
      </StorefrontPreviewFrame>
    </div>
  );
}

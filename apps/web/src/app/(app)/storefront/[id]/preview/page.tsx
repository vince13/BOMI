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
  return (
    <div>
      <StorefrontPreviewFrame>
        <Suspense fallback={<div className="min-h-[600px] bg-[#f7f3ec]" />}>
          <StorefrontExperience data={result.workspace.preview} preview />
        </Suspense>
      </StorefrontPreviewFrame>
    </div>
  );
}

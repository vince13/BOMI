import type { Metadata } from "next";
import { Suspense } from "react";
import { StorefrontExperience } from "../../../components/storefront/template/StorefrontExperience";
import { SAMPLE_STOREFRONT } from "../../../lib/storefront-sample";

export const metadata: Metadata = {
  title: `${SAMPLE_STOREFRONT.brand.name} — Sample Storefront`,
  description: SAMPLE_STOREFRONT.brand.tagline,
};

export default function DemoStorefrontPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f7f3ec]" />}>
      <StorefrontExperience data={SAMPLE_STOREFRONT} />
    </Suspense>
  );
}

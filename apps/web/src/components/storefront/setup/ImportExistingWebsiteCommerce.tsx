"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import type { PriceListChoice } from "../../../lib/storefront-catalogue-client";
import { importExistingWebsiteCommerce } from "../../../lib/storefront-website-commerce-import";
import type { DiscoveredWebsiteCommerce } from "../../../lib/storefront-website-commerce";

export function ImportExistingWebsiteCommerce({
  storefrontId,
  businessId,
  publicConfig,
  commerce,
  existingProducts,
  existingCategories,
  existingPolicyTypes,
  existingZoneNames,
  priceLists,
  collectionAddress,
}: {
  storefrontId: string;
  businessId: string;
  publicConfig: Record<string, unknown>;
  commerce: DiscoveredWebsiteCommerce;
  existingProducts: ReadonlyArray<{
    id: string;
    slug: string;
    attributes?: Record<string, unknown>;
    variants: Array<{
      id: string;
      name: string;
      prices: ReadonlyArray<unknown>;
      availability: ReadonlyArray<unknown>;
    }>;
    media: ReadonlyArray<{ publicPath?: string }>;
  }>;
  existingCategories: ReadonlyArray<{ id: string; slug: string }>;
  existingPolicyTypes: readonly string[];
  existingZoneNames: readonly string[];
  priceLists: readonly PriceListChoice[];
  collectionAddress: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const remaining = commerce.products.filter(
    (product) => !existingProducts.some((entry) => entry.slug === product.slug),
  ).length;
  const incomplete = existingProducts.some((product) => {
    const source = commerce.products.find((entry) => entry.slug === product.slug);
    const sourceImages = source?.images.length ?? (source?.imageUrl ? 1 : 0);
    return (
      product.media.length < sourceImages ||
      product.attributes?.websiteKind === undefined ||
      product.variants.some((variant) => variant.prices.length === 0 || variant.availability.length === 0)
    );
  });

  async function runImport() {
    setBusy(true);
    setError("");
    try {
      const result = await importExistingWebsiteCommerce({
        storefrontId,
        businessId,
        publicConfig,
        commerce,
        existingProducts,
        existingCategories,
        existingPolicyTypes,
        existingZoneNames,
        priceLists,
        collectionAddress,
      });
      toast.success(
        `${result.products} website product${result.products === 1 ? "" : "s"} imported as drafts. The website stays unchanged.`,
      );
      router.refresh();
    } catch (importError) {
      setError(
        importError instanceof Error
          ? importError.message
          : "Website commerce could not be imported.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bs-card p-5 sm:p-6">
      <p className="bs-kicker">Import from the existing website</p>
      <h2 className="bs-display mt-1 text-2xl">Bring the current commerce into BOMI.</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
        Import products, variants, prices, availability, website addresses, photographs, fulfilment,
        hours and draft policies. Everything stays unpublished. You can edit any value afterwards.
        Unchanged website values remain visible.
      </p>
      {error ? (
        <p role="alert" className="mt-3 rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        className="bs-btn bs-btn-primary mt-4"
        disabled={busy || commerce.products.length === 0}
        onClick={() => void runImport()}
      >
        {busy
          ? "Importing…"
          : remaining > 0
            ? `Import ${remaining} website product${remaining === 1 ? "" : "s"} as drafts`
            : incomplete
              ? "Finish importing website prices and photographs"
              : "Refresh imported website commerce"}
      </button>
    </section>
  );
}

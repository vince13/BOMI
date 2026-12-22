import Link from "next/link";
import { loadStorefrontWorkspace } from "../../../../../lib/storefront-workspace.server";
import { ProductCreateForm } from "../../../../../components/storefront/setup/ProductCreateForm";
import { BulkImportPanel } from "../../../../../components/storefront/setup/BulkImportPanel";
import { MediaPanel } from "../../../../../components/storefront/setup/MediaPanel";
import { ServicePeriodForm } from "../../../../../components/storefront/setup/ServicePeriodForm";
import { CategoryCreateForm } from "../../../../../components/storefront/setup/CategoryCreateForm";
import { StatusPill } from "../../../../../components/storefront/setup/SetupPrimitives";
import { ExistingWebsiteCommercePanel } from "../../../../../components/storefront/setup/ExistingWebsiteCommercePanel";
import { ImportExistingWebsiteCommerce } from "../../../../../components/storefront/setup/ImportExistingWebsiteCommerce";
import { CatalogueProductsSection } from "../../../../../components/storefront/setup/CatalogueProductsSection";
import { emptyWebsiteCommerce } from "../../../../../lib/storefront-website-commerce";
import { textConfig } from "../../../../../lib/storefront-onboarding-route";

export const dynamic = "force-dynamic";

function publicUrl(publicPath: string, tenantId: string): string {
  if (!publicPath) return "";
  if (/^https?:\/\//i.test(publicPath)) return publicPath;
  const base = process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL?.trim();
  return base ? `${base.replace(/\/+$/, "")}/${tenantId}/${publicPath.replace(/^\/+/, "")}` : "";
}

export default async function StorefrontCataloguePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await loadStorefrontWorkspace(id);
  if (!result.ok) {
    return (
      <section className="bs-card p-8 text-center">
        <h2 className="bs-display text-3xl">Catalogue unavailable.</h2>
        <p className="mt-3 text-sm text-[var(--bs-muted)]">{result.message}</p>
        <Link href="/storefront" className="bs-btn bs-btn-primary mt-5">
          Back to storefronts
        </Link>
      </section>
    );
  }
  const { workspace } = result;
  const { storefront, products, categories, priceLists, catalogue, media } = workspace;
  const existing = workspace.onboardingRoute === "existing_website";
  const commerce = workspace.discovery?.commerce ?? emptyWebsiteCommerce();
  const imported = products.some(
    (product) => product.attributes.importedFromExistingWebsite === true,
  );
  const defaultPriceList =
    priceLists.find((list) => list.status === "active" && list.isDefault) ??
    priceLists.find((list) => list.status === "active") ??
    priceLists[0];
  const categoryById = new Map(categories.map((category) => [category.id, category] as const));
  const publicationByProduct = new Map(
    catalogue.map((item) => [item.productId, item.status] as const),
  );
  const publishedCount = catalogue.filter((item) => item.status === "published").length;
  const activeCategories = categories.filter((category) => category.status === "active");

  const catalogueProducts = products.map((product) => {
    const images = [...product.media]
      .filter((entry) => entry.status !== "withdrawn" && entry.status !== "rejected")
      .sort((left, right) => left.position - right.position)
      .map((entry) => ({
        mediaId: entry.mediaId,
        altText: entry.altText,
        status: entry.status,
        position: entry.position,
        publicPath: entry.publicPath,
        url: publicUrl(entry.publicPath, storefront.tenantId) || entry.publicPath,
      }));
    const websiteSlug =
      typeof product.attributes.websiteSlug === "string"
        ? product.attributes.websiteSlug
        : typeof product.attributes.legacySlug === "string"
          ? product.attributes.legacySlug
          : "";
    const category = product.categoryId ? categoryById.get(product.categoryId) : null;
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description ?? "",
      status: product.status,
      categoryId: product.categoryId,
      categoryName: category?.name ?? "Uncategorised",
      publication: publicationByProduct.get(product.id) ?? null,
      priceMinor: product.variants[0]?.prices[0]?.amountMinor ?? 0,
      availabilityStatus: product.variants[0]?.availability[0]?.availabilityStatus ?? null,
      websiteSlug,
      attributes: product.attributes as Record<string, unknown>,
      images,
      variants: product.variants.map((variant) => ({
        id: variant.id,
        sku: variant.sku,
        name: variant.name,
        optionValues: variant.optionValues,
        priceMinor: variant.prices[0]?.amountMinor ?? 0,
        availabilityStatus: variant.availability[0]?.availabilityStatus ?? null,
      })),
    };
  });

  return (
    <div className="grid min-w-0 gap-6">
      <section className="bs-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <p className="bs-kicker">{existing ? "Commerce catalogue" : "Catalogue"}</p>
          <h2 className="bs-display mt-1 text-3xl">
            {existing ? "Approve what customers can buy." : "The menu customers see."}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
            {existing
              ? "Work in Products first. Use the website snapshot only when you need to compare with the live site. Nothing publishes until you choose to publish from each product."
              : "Manage products, options, prices, availability, photography and the windows when the kitchen is serving. Changes here flow into the storefront preview."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill tone="neutral">{products.length} products</StatusPill>
          <StatusPill tone="good">{publishedCount} on storefront</StatusPill>
          <StatusPill tone="accent">{media.length} media files</StatusPill>
        </div>
      </section>

      <CatalogueProductsSection
        storefrontId={storefront.id}
        businessId={storefront.businessId}
        defaultPriceListId={defaultPriceList?.id ?? null}
        categories={activeCategories}
        products={catalogueProducts}
        existingWebsite={existing}
        discoveryProductUrls={workspace.discovery?.productUrls ?? []}
      />

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <ProductCreateForm
          storefrontId={storefront.id}
          businessId={storefront.businessId}
          categories={activeCategories}
          priceLists={priceLists}
        />
        <div className="grid min-w-0 gap-6">
          <CategoryCreateForm businessId={storefront.businessId} categories={categories} />
          <ServicePeriodForm storefrontId={storefront.id} periods={workspace.servicePeriods} />
        </div>
      </div>

      {existing ? (
        <>
          <ExistingWebsiteCommercePanel commerce={commerce} imported={imported} />
          <ImportExistingWebsiteCommerce
            storefrontId={storefront.id}
            businessId={storefront.businessId}
            publicConfig={storefront.publicConfig}
            commerce={commerce}
            existingProducts={products.map((product) => ({
              id: product.id,
              slug: product.slug,
              attributes: product.attributes,
              variants: product.variants.map((variant) => ({
                id: variant.id,
                name: variant.name,
                prices: variant.prices,
                availability: variant.availability,
              })),
              media: product.media
                .filter((entry) => entry.status !== "withdrawn" && entry.status !== "rejected")
                .map((entry) => ({ publicPath: entry.publicPath })),
            }))}
            existingCategories={categories.map((category) => ({ id: category.id, slug: category.slug }))}
            existingPolicyTypes={workspace.policies.map((policy) => policy.policyType)}
            existingZoneNames={workspace.zones.map((zone) => zone.name)}
            priceLists={priceLists}
            collectionAddress={textConfig(storefront.publicConfig, "address")}
          />
        </>
      ) : null}

      <BulkImportPanel
        storefrontId={storefront.id}
        businessId={storefront.businessId}
        priceLists={priceLists}
        categories={activeCategories}
      />

      <MediaPanel
        businessId={storefront.businessId}
        media={media}
        associations={products.flatMap((product) =>
          product.media.map((entry) => ({ mediaId: entry.mediaId, productName: product.name })),
        )}
      />
    </div>
  );
}
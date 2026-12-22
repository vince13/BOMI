import Link from "next/link";
import { loadStorefrontWorkspace } from "../../../../../lib/storefront-workspace.server";
import { ProductCreateForm } from "../../../../../components/storefront/setup/ProductCreateForm";
import { ProductActions } from "../../../../../components/storefront/setup/ProductActions";
import { ProductEditForm } from "../../../../../components/storefront/setup/ProductEditForm";
import { ProductMediaManager } from "../../../../../components/storefront/setup/ProductMediaManager";
import { ProductMediaThumb } from "../../../../../components/storefront/setup/ProductMediaThumb";
import { BulkImportPanel } from "../../../../../components/storefront/setup/BulkImportPanel";
import { MediaPanel } from "../../../../../components/storefront/setup/MediaPanel";
import { ServicePeriodForm } from "../../../../../components/storefront/setup/ServicePeriodForm";
import { CategoryCreateForm } from "../../../../../components/storefront/setup/CategoryCreateForm";
import { StatusPill } from "../../../../../components/storefront/setup/SetupPrimitives";
import { ExistingWebsiteCommerceReview } from "../../../../../components/storefront/setup/ExistingWebsiteCommerceReview";
import { ImportExistingWebsiteCommerce } from "../../../../../components/storefront/setup/ImportExistingWebsiteCommerce";
import { emptyWebsiteCommerce } from "../../../../../lib/storefront-website-commerce";
import { textConfig } from "../../../../../lib/storefront-onboarding-route";
import { representativeAvailabilityLabel } from "../../../../../lib/storefront-availability-display";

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
              ? "The existing website commerce is listed below. Import it into BOMI as drafts, then change any product, variant, price, availability, photograph or website address. Unchanged values stay visible. The customer website is not altered, and nothing is published by importing."
              : "Manage products, options, prices, availability, photography and the windows when the kitchen is serving. Changes here flow into the storefront preview."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill tone="neutral">{products.length} products</StatusPill>
          <StatusPill tone="good">{publishedCount} published</StatusPill>
          <StatusPill tone="accent">{media.length} images</StatusPill>
        </div>
      </section>

      {existing ? <ExistingWebsiteCommerceReview commerce={commerce} imported={imported} /> : null}
      {existing ? (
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
      ) : null}

      <section className="bs-card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="bs-kicker">Products</p>
            <h2 className="bs-display mt-1 text-2xl">What is on the menu.</h2>
          </div>
          <Link href={`/storefront/${storefront.id}/preview`} className="bs-btn bs-btn-light">
            See it live in preview
          </Link>
        </div>
        {products.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#d8cfc2] p-8 text-center">
            <p className="bs-display text-2xl">
              {existing ? "BOMI has not imported the website catalogue yet." : "Your menu starts with one dish."}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--bs-muted)]">
              {existing
                ? "Import the existing website products above to review and edit them in BOMI. They stay drafts until you publish. Existing website photographs remain in place."
                : "Add a product below, or import a CSV with your whole menu. New products are saved as drafts so you can review prices and photographs before publishing anything to the storefront."}
            </p>
            {existing && workspace.discovery?.productUrls.length ? (
              <p className="mx-auto mt-3 max-w-md text-xs text-[var(--bs-muted)]">
                Existing product addresses found: {workspace.discovery.productUrls.slice(0, 6).join(", ")}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="mt-5 grid gap-3">
            {products.map((product) => {
              const images = [...product.media]
                .filter((entry) => entry.status !== "withdrawn" && entry.status !== "rejected")
                .sort((left, right) => left.position - right.position)
                .map((entry) => ({
                  ...entry,
                  url: publicUrl(entry.publicPath, storefront.tenantId) || entry.publicPath,
                }));
              const image =
                images.find((entry) => entry.status === "approved") ??
                images.find((entry) => /^https?:\/\//i.test(entry.url)) ??
                images[0];
              const category = product.categoryId ? categoryById.get(product.categoryId) : null;
              const publication = publicationByProduct.get(product.id) ?? null;
              const price = product.variants[0]?.prices[0]?.amountMinor ?? 0;
              const availability = product.variants[0]?.availability[0]?.availabilityStatus;
              const websiteSlug =
                typeof product.attributes.websiteSlug === "string"
                  ? product.attributes.websiteSlug
                  : typeof product.attributes.legacySlug === "string"
                    ? product.attributes.legacySlug
                    : "";
              return (
                <article
                  key={product.id}
                  className="flex min-w-0 flex-col gap-4 rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9] p-3 lg:flex-row lg:items-start"
                >
                  <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl bg-[#f2e4da] lg:w-28">
                    {image ? (
                      <ProductMediaThumb
                        mediaId={image.mediaId}
                        src={image.url}
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="grid h-full place-items-center text-xs text-[var(--bs-muted)]">
                        No image
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="bs-display break-words text-xl">{product.name}</h3>
                      <StatusPill tone={product.status === "active" ? "good" : "neutral"}>
                        {product.status === "active"
                          ? "Ready to publish"
                          : product.status === "draft"
                            ? "Draft"
                            : product.status}
                      </StatusPill>
                      <StatusPill tone={publication === "published" ? "accent" : "warn"}>
                        {publication === "published" ? "On storefront" : "Not on storefront"}
                      </StatusPill>
                    </div>
                    <p className="mt-1 line-clamp-1 text-sm text-[var(--bs-muted)]">
                      {product.description || "No description yet."}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--bs-muted)]">
                      <span>{category?.name ?? "Uncategorised"}</span>
                      <span>
                        {product.variants.length} variant{product.variants.length === 1 ? "" : "s"}
                      </span>
                      <span>₦{Math.round(price / 100).toLocaleString("en-NG")}</span>
                      {availability ? (
                        <span>{representativeAvailabilityLabel(availability, product.attributes)}</span>
                      ) : null}
                      {websiteSlug ? <span>Website page /products/{websiteSlug}</span> : null}
                      {product.attributes.mediaDecision === "retain_existing_website_image" ||
                      product.attributes.mediaDecision === "retain_existing_website_images" ? (
                        <span>Images retained from the existing website</span>
                      ) : null}
                      <span>
                        {images.length} image{images.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    {images.length > 1 ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {images.map((entry, index) => (
                          <div key={entry.mediaId} className="h-12 w-12 overflow-hidden rounded-lg bg-[#f2e4da]">
                            <ProductMediaThumb
                              mediaId={entry.mediaId}
                              src={entry.url}
                              alt={entry.altText || `${product.name} image ${index + 1}`}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {product.variants.length > 1 ? (
                      <ul className="mt-2 grid gap-1 text-xs text-[var(--bs-muted)]">
                        {product.variants.map((variant) => (
                          <li key={variant.id}>
                            {variant.name}: ₦
                            {Math.round((variant.prices[0]?.amountMinor ?? 0) / 100).toLocaleString("en-NG")}
                            {variant.availability[0]?.availabilityStatus
                              ? ` · ${representativeAvailabilityLabel(
                                  variant.availability[0].availabilityStatus,
                                  product.attributes,
                                )}`
                              : ""}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <ProductEditForm
                      productId={product.id}
                      name={product.name}
                      slug={product.slug}
                      description={product.description}
                      websiteSlug={websiteSlug}
                      categoryId={product.categoryId}
                      categories={categories.filter((category) => category.status === "active")}
                      attributes={product.attributes}
                      priceListId={defaultPriceList?.id ?? null}
                      variants={product.variants.map((variant) => ({
                        id: variant.id,
                        sku: variant.sku,
                        name: variant.name,
                        optionValues: variant.optionValues,
                        priceMinor: variant.prices[0]?.amountMinor ?? 0,
                        availabilityStatus: variant.availability[0]?.availabilityStatus ?? null,
                      }))}
                    />
                    <ProductMediaManager
                      businessId={storefront.businessId}
                      productId={product.id}
                      productName={product.name}
                      images={product.media.map((entry) => ({
                        mediaId: entry.mediaId,
                        publicPath: publicUrl(entry.publicPath, storefront.tenantId) || entry.publicPath,
                        altText: entry.altText,
                        status: entry.status,
                        position: entry.position,
                      }))}
                    />
                  </div>
                  <div className="flex min-w-0 flex-wrap gap-2 lg:w-44 lg:shrink-0 lg:flex-col">
                    <ProductActions
                      productId={product.id}
                      storefrontId={storefront.id}
                      priceListId={defaultPriceList?.id ?? null}
                      publicationStatus={publication}
                      productStatus={product.status}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <ProductCreateForm
          storefrontId={storefront.id}
          businessId={storefront.businessId}
          categories={categories.filter((category) => category.status === "active")}
          priceLists={priceLists}
        />
        <div className="grid min-w-0 gap-6">
          <CategoryCreateForm businessId={storefront.businessId} categories={categories} />
          <ServicePeriodForm storefrontId={storefront.id} periods={workspace.servicePeriods} />
        </div>
      </div>

      <BulkImportPanel
        storefrontId={storefront.id}
        businessId={storefront.businessId}
        priceLists={priceLists}
        categories={categories.filter((category) => category.status === "active")}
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

import Link from "next/link";
import { loadStorefrontWorkspace } from "../../../../../lib/storefront-workspace.server";
import { ProductCreateForm } from "../../../../../components/storefront/setup/ProductCreateForm";
import { ProductActions } from "../../../../../components/storefront/setup/ProductActions";
import { ProductEditForm } from "../../../../../components/storefront/setup/ProductEditForm";
import { BulkImportPanel } from "../../../../../components/storefront/setup/BulkImportPanel";
import { MediaPanel } from "../../../../../components/storefront/setup/MediaPanel";
import { ServicePeriodForm } from "../../../../../components/storefront/setup/ServicePeriodForm";
import { CategoryCreateForm } from "../../../../../components/storefront/setup/CategoryCreateForm";
import { StatusPill } from "../../../../../components/storefront/setup/SetupPrimitives";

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
    <div className="grid gap-6">
      <section className="bs-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <p className="bs-kicker">{existing ? "Commerce catalogue" : "Catalogue"}</p>
          <h2 className="bs-display mt-1 text-3xl">
            {existing ? "Approve what customers can buy." : "The menu customers see."}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
            {existing
              ? "The existing website already has product pages and photographs. BOMI still needs an approved commerce catalogue: sellable products, variants, prices, stock and URL mapping. Existing website copy is proposed information, not published inventory."
              : "Manage products, options, prices, availability, photography and the windows when the kitchen is serving. Changes here flow into the storefront preview."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill tone="neutral">{products.length} products</StatusPill>
          <StatusPill tone="good">{publishedCount} published</StatusPill>
          <StatusPill tone="accent">{media.length} images</StatusPill>
        </div>
      </section>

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
              {existing ? "The website can stay live with an empty BOMI catalogue." : "Your menu starts with one dish."}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--bs-muted)]">
              {existing
                ? "This is a commerce onboarding gap. Add only business-approved products. Do not import demonstration items as live inventory, and keep existing website photographs until a replacement is approved."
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
              const image = product.media
                .map((entry) => publicUrl(entry.publicPath, storefront.tenantId))
                .find(Boolean);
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
                  className="flex flex-col gap-4 rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9] p-3 sm:flex-row sm:items-center"
                >
                  <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl bg-[#f2e4da] sm:w-28">
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={image} alt={product.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full place-items-center text-xs text-[var(--bs-muted)]">
                        No image
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="bs-display text-xl">{product.name}</h3>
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
                      {availability ? <span>{availability.replaceAll("_", " ")}</span> : null}
                      {websiteSlug ? <span>Website page /products/{websiteSlug}</span> : null}
                    </div>
                    <ProductEditForm
                      productId={product.id}
                      name={product.name}
                      slug={product.slug}
                      description={product.description}
                      websiteSlug={websiteSlug}
                      categoryId={product.categoryId}
                      categories={categories.filter((category) => category.status === "active")}
                      priceListId={defaultPriceList?.id ?? null}
                      variantId={product.variants[0]?.id ?? null}
                      priceMinor={price}
                      availabilityStatus={availability ?? null}
                    />
                  </div>
                  <div className="shrink-0">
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

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <ProductCreateForm
          storefrontId={storefront.id}
          businessId={storefront.businessId}
          categories={categories.filter((category) => category.status === "active")}
          priceLists={priceLists}
        />
        <div className="grid gap-6">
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

      <MediaPanel businessId={storefront.businessId} media={media} />
    </div>
  );
}

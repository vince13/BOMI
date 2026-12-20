"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { StorefrontImage } from "./StorefrontImage";
import {
  collectionAvailabilityMessage,
  deliveryAvailabilityMessage,
  eligibleCoverageGeography,
  formatDeliverySlots,
} from "../../../lib/storefront-delivery";
import {
  cartTotals,
  formatMoney,
  type StorefrontCartLine,
  type StorefrontData,
  type StorefrontProduct,
} from "../../../lib/storefront-types";

type ViewName = "home" | "product" | "cart" | "checkout" | "confirmation" | "tracking";

interface OrderLineView {
  productName: string;
  variantName: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
}

type StorefrontPaymentMethod =
  | "online_prepaid"
  | "cash_on_delivery"
  | "cash_on_collection"
  | "not_required";

interface CheckoutPaymentOptions {
  paymentsEnabled: boolean;
  codAllowed: boolean;
  methods: string[];
  onlineProviders: Array<{ providerKey: string; displayName: string; isPreferred: boolean }>;
}

interface OrderView {
  reference: string;
  status: string;
  paymentStatus?: string;
  paymentMethod?: string;
  paymentIntentReference?: string;
  paymentIntentStatus?: string;
  currencyCode: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  fulfilmentMethod?: string;
  requestedFor?: string | null;
  placedAt?: string;
  contactName?: string;
  lines: OrderLineView[];
  events?: Array<{ eventType: string; occurredAt: string }>;
}

function shortText(value: string, max = 110): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max).trimEnd()}…`;
}

export function StorefrontExperience({
  data,
  preview = false,
}: {
  data: StorefrontData;
  preview?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const productSlug = searchParams.get("product");
  const viewParam = searchParams.get("view");
  const categoryParam = searchParams.get("category");
  const referenceParam = searchParams.get("reference");
  const view: ViewName = productSlug
    ? "product"
    : viewParam === "cart" ||
        viewParam === "checkout" ||
        viewParam === "confirmation" ||
        viewParam === "tracking"
      ? viewParam
      : "home";
  const checkoutMode = preview || data.demo;
  const storageKey = `sf_cart_${data.storefrontId}`;

  const [lines, setLines] = useState<StorefrontCartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<OrderView | null>(null);
  const [notice, setNotice] = useState("");
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) setLines(parsed as StorefrontCartLine[]);
      }
    } catch {
      // Personal cart state is best-effort; the menu still works without it.
    }
    setCartReady(true);
  }, [storageKey]);

  useEffect(() => {
    if (!cartReady) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(lines));
    } catch {
      // Ignore storage quota/privacy failures.
    }
  }, [cartReady, lines, storageKey]);

  useEffect(() => {
    setMobileNav(false);
  }, [pathname, viewParam, productSlug, categoryParam]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const totals = useMemo(
    () => cartTotals(lines, data.products, data.delivery),
    [lines, data.products, data.delivery],
  );
  const selectedProduct = productSlug
    ? data.products.find((product) => product.slug === productSlug)
    : undefined;
  const visibleProducts = categoryParam
    ? data.products.filter((product) => product.categorySlug === categoryParam)
    : data.products;

  function go(next: ViewName, extra: Record<string, string | undefined> = {}) {
    const nextParams = new URLSearchParams();
    if (next !== "home") nextParams.set("view", next);
    for (const [key, value] of Object.entries(extra)) {
      if (value) nextParams.set(key, value);
    }
    const query = nextParams.toString();
    setNotice("");
    router.push(`${pathname}${query ? `?${query}` : ""}`, { scroll: true });
  }

  function openProduct(slug: string) {
    go("product", { product: slug });
  }

  function addToCart(product: StorefrontProduct, variantId?: string, quantity = 1) {
    const resolvedVariant =
      variantId ??
      product.variants.find((variant) => variant.availability !== "out_of_stock")?.id ??
      product.variants[0]?.id ??
      `${product.id}-default`;
    setLines((current) => {
      const existing = current.find(
        (line) => line.productId === product.id && line.variantId === resolvedVariant,
      );
      if (existing) {
        return current.map((line) =>
          line === existing ? { ...line, quantity: Math.min(20, line.quantity + quantity) } : line,
        );
      }
      return [...current, { productId: product.id, variantId: resolvedVariant, quantity }];
    });
    setNotice(`${product.name} added to your bag`);
  }

  function setLineQuantity(index: number, quantity: number) {
    if (quantity <= 0) {
      setLines((current) => current.filter((_, lineIndex) => lineIndex !== index));
      return;
    }
    setLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, quantity: Math.min(20, quantity) } : line,
      ),
    );
  }

  function clearCart() {
    setLines([]);
  }

  return (
    <div
      className="sf-root min-h-screen"
      style={
        {
          "--sf-accent": data.brand.accent,
          "--sf-accent-soft": data.brand.accentSoft,
          "--sf-bg": data.brand.background,
          "--sf-surface": data.brand.surface,
          "--sf-ink": data.brand.ink,
        } as React.CSSProperties
      }
    >
      {preview || data.demo ? (
        <div className="bg-[var(--sf-accent)] px-4 py-2 text-center text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-white">
          {preview
            ? "Storefront preview — not yet published"
            : "Sample storefront — design preview only"}
        </div>
      ) : null}

      <Header
        data={data}
        count={totals.itemCount}
        view={view}
        mobileNav={mobileNav}
        setMobileNav={setMobileNav}
        go={go}
      />

      <main>
        {view === "product" ? (
          selectedProduct ? (
            <ProductView
              key={selectedProduct.id}
              data={data}
              product={selectedProduct}
              go={go}
              addToCart={addToCart}
              preview={checkoutMode}
            />
          ) : (
            <EmptyState
              title="That dish has moved on."
              body="It may no longer be on today's menu. Explore what is cooking now."
              action="Back to the menu"
              onAction={() => go("home")}
            />
          )
        ) : null}

        {view === "home" ? (
          <HomeView
            data={data}
            category={categoryParam}
            products={visibleProducts}
            go={go}
            openProduct={openProduct}
            addToCart={addToCart}
          />
        ) : null}

        {view === "cart" ? (
          <CartView
            data={data}
            lines={lines}
            totals={totals}
            setLineQuantity={setLineQuantity}
            go={go}
            openProduct={openProduct}
          />
        ) : null}

        {view === "checkout" ? (
          <CheckoutView
            data={data}
            lines={lines}
            totals={totals}
            checkoutMode={checkoutMode}
            go={go}
            onPlaced={(order) => {
              setPlacedOrder(order);
              clearCart();
              go("confirmation", { reference: order.reference });
            }}
          />
        ) : null}

        {view === "confirmation" ? (
          <ConfirmationView
            data={data}
            order={placedOrder}
            reference={referenceParam}
            checkoutMode={checkoutMode}
            go={go}
          />
        ) : null}

        {view === "tracking" ? (
          <TrackingView
            data={data}
            order={placedOrder}
            reference={referenceParam}
            checkoutMode={checkoutMode}
            go={go}
          />
        ) : null}
      </main>

      {notice ? (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[var(--sf-ink)] px-5 py-3 text-sm font-medium text-[var(--sf-surface)] shadow-xl"
        >
          {notice}
        </div>
      ) : null}

      {view === "home" || view === "product" ? (
        <Footer data={data} go={go} />
      ) : (
        <footer className="border-t border-[var(--sf-line)] px-4 py-8 text-center text-xs text-[var(--sf-muted)]">
          <button type="button" className="sf-link font-medium" onClick={() => go("home")}>
            {data.brand.name}
          </button>
          <span className="mx-2">·</span>
          {data.brand.footerNote}
        </footer>
      )}
    </div>
  );
}

function Header({
  data,
  count,
  view,
  mobileNav,
  setMobileNav,
  go,
}: {
  data: StorefrontData;
  count: number;
  view: ViewName;
  mobileNav: boolean;
  setMobileNav: (open: boolean) => void;
  go: (view: ViewName) => void;
}) {
  const links: Array<{ label: string; action: () => void }> = [
    { label: "Menu", action: () => go("home") },
    { label: "Our story", action: () => go("home") },
    { label: "Visit", action: () => go("home") },
  ];
  const announcement = data.delivery.available
    ? data.brand.deliveryNote
    : data.delivery.serviceEnabled
      ? deliveryAvailabilityMessage(data.delivery)
      : data.delivery.collectionEnabled
        ? data.brand.collectionNote
        : "Ordering details are shown at checkout";
  return (
    <>
      <div className="sf-announcement flex min-w-0 items-center justify-center gap-2 px-4 py-2 text-center">
        <span className="hidden shrink-0 sm:inline">◆</span>
        <span className="min-w-0 truncate">{announcement}</span>
        <span className="hidden shrink-0 sm:inline">◆</span>
      </div>
      <header className="sf-header">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-4 sm:gap-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              className="sf-icon-btn shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-accent)] md:hidden"
              aria-label={mobileNav ? "Close menu" : "Open menu"}
              aria-expanded={mobileNav}
              onClick={() => setMobileNav(!mobileNav)}
            >
              <span className="grid gap-1.5">
                <span className="block h-px w-4 bg-current" />
                <span className="block h-px w-4 bg-current" />
                <span className="block h-px w-4 bg-current" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => go("home")}
              className="sf-link flex min-w-0 items-center gap-2.5 rounded-sm text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-accent)] sm:gap-3"
              aria-label={`${data.brand.name} home`}
              title={data.brand.name}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[var(--sf-ink)] text-[0.68rem] font-semibold tracking-[0.06em]">
                {data.brand.logoMark}
              </span>
              <span className="min-w-0">
                <span className="sf-serif block truncate text-base leading-tight sm:text-xl">
                  {data.brand.name}
                </span>
                <span className="mt-1 hidden truncate text-[0.6rem] font-semibold uppercase tracking-[0.18em] text-[var(--sf-muted)] sm:block">
                  Kitchen & table
                </span>
              </span>
            </button>
          </div>

          <nav aria-label="Storefront" className="hidden shrink-0 items-center gap-8 md:flex">
            {links.map((link) => (
              <button
                key={link.label}
                type="button"
                onClick={link.action}
                className="sf-link rounded-sm text-sm font-medium text-[var(--sf-ink)]/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-accent)]"
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              className="sf-btn sf-btn-light hidden px-4 py-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-accent)] sm:inline-flex"
              onClick={() => go("home")}
            >
              View menu
            </button>
            <button
              type="button"
              className="sf-btn sf-btn-primary relative px-3 py-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-accent)] sm:px-4"
              onClick={() => go("cart")}
              aria-label={`Open bag, ${count} item${count === 1 ? "" : "s"}`}
            >
              <span>Bag</span>
              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[var(--sf-surface)]/15 px-1 text-[0.68rem]">
                {count}
              </span>
            </button>
          </div>
        </div>

        {mobileNav ? (
          <div className="border-t border-[var(--sf-line)] bg-[var(--sf-bg)] px-4 py-4 md:hidden">
            <nav aria-label="Mobile storefront" className="grid gap-1">
              {links.map((link) => (
                <button
                  key={link.label}
                  type="button"
                  onClick={link.action}
                  className="rounded-lg px-3 py-3 text-left text-base font-medium hover:bg-[var(--sf-accent-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-accent)]"
                >
                  {link.label}
                </button>
              ))}
              {view !== "home" ? (
                <button
                  type="button"
                  onClick={() => go("home")}
                  className="rounded-lg px-3 py-3 text-left text-base font-medium text-[var(--sf-accent)]"
                >
                  Back to menu
                </button>
              ) : null}
            </nav>
          </div>
        ) : null}
      </header>
    </>
  );
}

function HomeView({
  data,
  category,
  products,
  go,
  openProduct,
  addToCart,
}: {
  data: StorefrontData;
  category: string | null;
  products: StorefrontProduct[];
  go: (view: ViewName, extra?: Record<string, string | undefined>) => void;
  openProduct: (slug: string) => void;
  addToCart: (product: StorefrontProduct, variantId?: string) => void;
}) {
  const periodsToShow = data.servicePeriods.slice(0, 2);
  const featured = data.products.filter((product) => product.featured);
  const gridProducts = featured.length > 0 ? featured : data.products.slice(0, 4);
  const activeCategory = data.categories.find((item) => item.slug === category);
  return (
    <>
      <section className="mx-auto max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pt-12 lg:px-8">
        <div className="grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
          <div className="sf-rise max-w-xl">
            {data.brand.eyebrow ? (
              <p className="sf-eyebrow flex items-center gap-3">
                <span className="inline-block h-px w-8 bg-[var(--sf-accent)]" />
                {data.brand.eyebrow}
              </p>
            ) : null}
            <h1 className="sf-display mt-6 text-[clamp(3.4rem,8vw,6.8rem)]">
              {data.brand.heroTitle}
            </h1>
            <p className="mt-7 max-w-lg text-base leading-relaxed text-[var(--sf-muted)] sm:text-lg">
              {data.brand.heroBody || "Introduction not set yet."}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#menu" className="sf-btn sf-btn-primary px-6 py-3.5">
                Explore the menu
                <span aria-hidden>→</span>
              </a>
              <button
                type="button"
                className="sf-btn sf-btn-light px-6 py-3.5"
                onClick={() => go("home")}
              >
                Order for later
              </button>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 border-t border-[var(--sf-line)] pt-6 text-sm text-[var(--sf-muted)]">
              <span>
                <strong className="block font-semibold text-[var(--sf-ink)]">Kitchen open</strong>
                {periodsToShow.length > 0
                  ? periodsToShow
                      .map((period) => `${period.name} ${period.startTime}–${period.endTime}`)
                      .join(" · ")
                  : "Hours to be confirmed"}
              </span>
              <span>
                <strong className="block font-semibold text-[var(--sf-ink)]">Delivery</strong>
                {data.delivery.available
                  ? data.brand.deliveryNote
                  : deliveryAvailabilityMessage(data.delivery) ||
                    "Delivery availability is shown at checkout."}
              </span>
            </div>
          </div>

          <div className="sf-rise sf-hero-image relative aspect-[4/5] max-h-[660px] w-full lg:aspect-[4/4.7]">
            <StorefrontImage
              src={data.brand.heroImage}
              alt={`${data.brand.name} signature table`}
              label={data.brand.name}
              className="h-full w-full"
            />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-3 rounded-2xl border border-white/20 bg-white/85 p-4 text-[var(--sf-ink)] shadow-lg backdrop-blur-md sm:bottom-7 sm:left-7 sm:right-7 sm:p-5">
              <div>
                <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-[var(--sf-accent)]">
                  From the kitchen
                </p>
                <p className="sf-serif mt-1 text-xl leading-tight sm:text-2xl">
                  {gridProducts[0]?.name ?? "Menu not set yet"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[var(--sf-muted)]">
                  {gridProducts[0] ? "starts at" : "catalogue"}
                </p>
                <p className="sf-serif text-xl">
                  {gridProducts[0]
                    ? formatMoney(gridProducts[0].priceMinor, data.currency)
                    : "No items yet"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="sf-service-strip">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-7 sm:grid-cols-3 sm:px-6 lg:px-8">
          {(data.demo
            ? [
                [
                  "01",
                  "Small-batch cooking",
                  "Every plate is cooked to order, never held under a lamp.",
                ],
                ["02", "From the fire", "Our grill and clay oven do the heavy lifting."],
                [
                  "03",
                  data.delivery.available
                    ? "Delivered warm"
                    : data.delivery.collectionEnabled
                      ? "Ready to collect"
                      : "Ordering options",
                  data.delivery.available
                    ? data.brand.deliveryNote
                    : data.delivery.collectionEnabled
                      ? data.brand.collectionNote
                      : "Checkout shows the current delivery and collection options.",
                ],
              ]
            : [
                ["01", data.brand.tagline || "Tagline not set yet", data.brand.description || "Business description not set yet."],
                [
                  "02",
                  "Delivery",
                  data.delivery.available
                    ? data.brand.deliveryNote || "Delivery details are confirmed at checkout."
                    : deliveryAvailabilityMessage(data.delivery) || "Delivery is not configured yet.",
                ],
                [
                  "03",
                  "Collection",
                  data.delivery.collectionEnabled
                    ? data.brand.collectionNote || "Collection details are confirmed at checkout."
                    : collectionAvailabilityMessage(data.delivery),
                ],
              ]
          ).map(([number, title, body]) => (
            <div key={number} className="flex gap-4">
              <span className="sf-serif text-lg text-[var(--sf-accent)]">{number}</span>
              <div>
                <h2 className="text-sm font-semibold">{title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--sf-muted)]">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="sf-eyebrow">Find your mood</p>
            <h2 className="sf-display mt-2 text-4xl sm:text-5xl">A little of everything.</h2>
          </div>
          <div className="sf-scroll flex max-w-full gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              className={`sf-pill whitespace-nowrap ${!category ? "sf-pill-active" : ""}`}
              onClick={() => go("home")}
            >
              All
            </button>
            {data.categories.map((item) => (
              <button
                key={item.slug}
                type="button"
                className={`sf-pill whitespace-nowrap ${category === item.slug ? "sf-pill-active" : ""}`}
                onClick={() => go("home", { category: item.slug })}
              >
                {item.name}
              </button>
            ))}
          </div>
        </div>

        <div id="menu" className="mt-9 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {products.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-[var(--sf-line-strong)] p-10 text-center">
              <p className="sf-serif text-2xl">Nothing in this section yet.</p>
              <p className="mt-2 text-sm text-[var(--sf-muted)]">
                {data.demo
                  ? "Explore the rest of the menu while we finish plating."
                  : "No approved products are on this preview yet."}
              </p>
            </div>
          ) : null}
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              currency={data.currency}
              openProduct={openProduct}
              addToCart={addToCart}
            />
          ))}
        </div>
      </section>

      <section className="sf-dark px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="sf-story-image aspect-[5/4] overflow-hidden rounded-[1.75rem] bg-[var(--sf-dark-soft)]">
            <StorefrontImage
              src={data.brand.storyImage}
              alt={`Inside ${data.brand.name}`}
              label={data.brand.name}
              className="h-full w-full"
            />
          </div>
          <div className="max-w-xl">
            <p className="sf-eyebrow">Our kitchen</p>
            <h2 className="sf-display mt-4 text-4xl sm:text-5xl">
              {data.brand.storyTitle || "Story not set yet"}
            </h2>
            <p className="mt-5 text-base leading-relaxed text-[#e8dfd4]">
              {data.brand.storyBody || "Add the approved kitchen story in Appearance."}
            </p>
            {data.demo ? (
              <div className="mt-8 flex flex-wrap gap-2">
                {["Live fire", "Market produce", "Cooked to order", "Small batches"].map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-white/20 px-3 py-1.5 text-xs text-[#efe7dc]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section id="visit" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid gap-8 rounded-[1.75rem] border border-[var(--sf-line)] bg-[var(--sf-surface)] p-6 sm:p-10 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <p className="sf-eyebrow">Come by</p>
            <h2 className="sf-display mt-3 text-4xl sm:text-5xl">
              {data.demo ? "Pull up a chair." : data.brand.name}
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-[var(--sf-muted)]">
              {activeCategory?.description || data.brand.description || "Visit details not set yet."}
            </p>
            <div className="mt-8 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--sf-muted)]">
                  Find us
                </p>
                <p className="mt-1 text-sm">{data.brand.address || "Address coming soon"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--sf-muted)]">
                  Say hello
                </p>
                <p className="mt-1 text-sm">{data.brand.contactPhone || "Phone coming soon"}</p>
                <p className="text-sm text-[var(--sf-muted)]">{data.brand.contactEmail}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--sf-muted)]">
                  Delivery
                </p>
                <p className="mt-1 text-sm">
                  {data.delivery.available
                    ? data.brand.deliveryNote || "Delivery details are confirmed at checkout."
                    : deliveryAvailabilityMessage(data.delivery) || "Delivery is not configured yet."}
                </p>
                {data.delivery.available ? (
                  <p className="text-xs text-[var(--sf-muted)]">
                    {data.delivery.coverageLabels.length > 0
                      ? data.delivery.coverageLabels.slice(0, 4).join(" · ")
                      : "Coverage is confirmed at checkout"}
                  </p>
                ) : null}
              </div>
              {data.delivery.collectionEnabled ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--sf-muted)]">
                    Collection
                  </p>
                  <p className="mt-1 text-sm">{data.brand.collectionNote}</p>
                  {data.delivery.collectionPoints[0] ? (
                    <p className="text-xs text-[var(--sf-muted)]">
                      {data.delivery.collectionPoints[0].name} ·{" "}
                      {data.delivery.collectionPoints[0].addressLine}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
          <div className="rounded-[1.25rem] bg-[var(--sf-bg)] p-5">
            <p className="sf-eyebrow">Service today</p>
            <ul className="mt-4 space-y-3">
              {periodsToShow.length > 0 ? (
                periodsToShow.map((period) => (
                  <li key={period.id} className="flex items-center justify-between gap-4 text-sm">
                    <span className="font-medium">{period.name}</span>
                    <span className="text-[var(--sf-muted)]">
                      {period.startTime}–{period.endTime}
                    </span>
                  </li>
                ))
              ) : (
                <li className="text-sm text-[var(--sf-muted)]">
                  {data.demo ? "Hours shown at checkout." : "Hours to be confirmed."}
                </li>
              )}
            </ul>
            <div className="sf-rule my-5" />
            <p className="text-xs leading-relaxed text-[var(--sf-muted)]">
              {data.demo
                ? "Orders are prepared fresh. Delivery times are estimates and may vary during peak service."
                : "Preparation and delivery times appear after they are approved."}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

function ProductCard({
  product,
  currency,
  openProduct,
  addToCart,
}: {
  product: StorefrontProduct;
  currency: string;
  openProduct: (slug: string) => void;
  addToCart: (product: StorefrontProduct) => void;
}) {
  const availableVariant = product.variants.find(
    (variant) => variant.availability !== "out_of_stock",
  );
  return (
    <article className="sf-product-card group">
      <button
        type="button"
        onClick={() => openProduct(product.slug)}
        className="block w-full text-left"
        aria-label={`View ${product.name}`}
      >
        <div className="sf-product-image aspect-[4/4.6] w-full rounded-[1.1rem]">
          <StorefrontImage
            src={product.image}
            alt={product.name}
            label={product.name}
            className="h-full w-full"
          />
          {product.badges[0] ? (
            <span className="absolute left-3 top-3 z-10 rounded-full bg-[var(--sf-surface)]/92 px-3 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-[var(--sf-ink)] shadow-sm">
              {product.badges[0]}
            </span>
          ) : null}
        </div>
        <div className="mt-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="sf-serif text-2xl leading-tight">{product.name}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--sf-muted)]">
              {shortText(product.description, 92)}
            </p>
          </div>
          <p className="shrink-0 pt-1 text-sm font-semibold">
            {formatMoney(availableVariant?.priceMinor ?? product.priceMinor, currency)}
          </p>
        </div>
      </button>
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-xs text-[var(--sf-muted)]">
          {product.availability === "out_of_stock"
            ? "Sold out"
            : product.prepTime
              ? `Ready in ${product.prepTime}`
              : "Cooked to order"}
        </span>
        <button
          type="button"
          className="sf-btn sf-btn-light px-4 py-2.5 text-xs"
          onClick={() => addToCart(product)}
          disabled={product.availability === "out_of_stock"}
        >
          Add to bag
        </button>
      </div>
    </article>
  );
}

function ProductView({
  data,
  product,
  go,
  addToCart,
  preview,
}: {
  data: StorefrontData;
  product: StorefrontProduct;
  go: (view: ViewName, extra?: Record<string, string | undefined>) => void;
  addToCart: (product: StorefrontProduct, variantId?: string, quantity?: number) => void;
  preview: boolean;
}) {
  const [variantId, setVariantId] = useState(
    product.variants.find((variant) => variant.availability !== "out_of_stock")?.id ??
      product.variants[0]?.id ??
      `${product.id}-default`,
  );
  const [quantity, setQuantity] = useState(1);
  const selectedVariant = product.variants.find((variant) => variant.id === variantId);
  const selectedUnavailable = selectedVariant?.availability === "out_of_stock";
  const productUnavailable = product.availability === "out_of_stock";
  const price = selectedVariant?.priceMinor ?? product.priceMinor;
  const related = data.products
    .filter((item) => item.id !== product.id && item.categorySlug === product.categorySlug)
    .slice(0, 2);
  const gallery = product.gallery.length > 0 ? product.gallery : [product.image];
  const [activeImage, setActiveImage] = useState(gallery[0]);
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <button
        type="button"
        onClick={() => go("home")}
        className="sf-link mb-7 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--sf-muted)]"
      >
        <span aria-hidden>←</span> Back to menu
      </button>
      <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
        <div>
          <div className="sf-hero-image aspect-[4/4.3] w-full">
            <StorefrontImage
              src={activeImage}
              alt={product.name}
              label={product.name}
              className="h-full w-full"
            />
          </div>
          {gallery.length > 1 ? (
            <div className="mt-3 grid grid-cols-4 gap-3">
              {gallery.map((image) => (
                <button
                  key={image}
                  type="button"
                  onClick={() => setActiveImage(image)}
                  className={`aspect-square overflow-hidden rounded-xl border ${
                    activeImage === image ? "border-[var(--sf-ink)]" : "border-transparent"
                  }`}
                >
                  <StorefrontImage
                    src={image}
                    alt={product.name}
                    label=""
                    className="h-full w-full"
                  />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="sf-eyebrow">{product.tags.join(" · ") || "From the kitchen"}</p>
          <h1 className="sf-display mt-3 text-4xl sm:text-5xl">{product.name}</h1>
          <p className="mt-5 text-base leading-relaxed text-[var(--sf-muted)]">
            {product.description}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <span className="sf-serif text-3xl">{formatMoney(price, data.currency)}</span>
            {product.compareAtMinor !== null && product.compareAtMinor > price ? (
              <span className="text-sm text-[var(--sf-muted)] line-through">
                {formatMoney(product.compareAtMinor, data.currency)}
              </span>
            ) : null}
            {product.prepTime ? (
              <span className="rounded-full bg-[var(--sf-accent-soft)] px-3 py-1 text-xs font-medium text-[var(--sf-ink)]">
                Ready in {product.prepTime}
              </span>
            ) : null}
          </div>

          {product.variants.length > 1 ? (
            <fieldset className="mt-8">
              <legend className="sf-label">Choose an option</legend>
              <div className="mt-2 grid gap-2">
                {product.variants.map((variant) => {
                  const unavailable = variant.availability === "out_of_stock";
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      disabled={unavailable}
                      onClick={() => setVariantId(variant.id)}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                        variantId === variant.id
                          ? "border-[var(--sf-ink)] bg-[var(--sf-surface)]"
                          : "border-[var(--sf-line)] bg-transparent hover:border-[var(--sf-line-strong)]"
                      } ${unavailable ? "cursor-not-allowed opacity-45" : ""}`}
                    >
                      <span className="font-medium">
                        {variant.name}
                        {unavailable ? " · Sold out" : ""}
                      </span>
                      <span>{formatMoney(variant.priceMinor, data.currency)}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ) : null}

          <div className="mt-8 flex items-center gap-3">
            <div className="flex items-center rounded-full border border-[var(--sf-line-strong)]">
              <button
                type="button"
                className="grid h-11 w-11 place-items-center text-lg"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}
              >
                −
              </button>
              <span className="w-8 text-center text-sm font-semibold" aria-live="polite">
                {quantity}
              </span>
              <button
                type="button"
                className="grid h-11 w-11 place-items-center text-lg"
                aria-label="Increase quantity"
                onClick={() => setQuantity((value) => Math.min(20, value + 1))}
              >
                +
              </button>
            </div>
            <button
              type="button"
              className="sf-btn sf-btn-primary flex-1 px-6 py-3.5"
              disabled={productUnavailable || selectedUnavailable}
              onClick={() => {
                addToCart(product, variantId, quantity);
                go("cart");
              }}
            >
              {productUnavailable || selectedUnavailable
                ? "Sold out"
                : `Add to bag · ${formatMoney(price * quantity, data.currency)}`}
            </button>
          </div>

          <div className="mt-8 grid gap-3 rounded-2xl border border-[var(--sf-line)] bg-[var(--sf-surface)] p-4 text-sm">
            {data.delivery.serviceEnabled ? (
              <p className="flex items-start gap-3">
                <span aria-hidden className="text-[var(--sf-accent)]">
                  ●
                </span>
                <span>
                  {data.delivery.available
                    ? data.brand.deliveryNote
                    : deliveryAvailabilityMessage(data.delivery)}
                </span>
              </p>
            ) : null}
            {data.delivery.collectionEnabled ? (
              <p className="flex items-start gap-3">
                <span aria-hidden className="text-[var(--sf-accent)]">
                  ●
                </span>
                <span>{data.brand.collectionNote}</span>
              </p>
            ) : null}
            <p className="text-xs leading-relaxed text-[var(--sf-muted)]">
              Allergens and ingredients can be confirmed with the kitchen before ordering.
            </p>
          </div>
        </div>
      </div>

      {related.length > 0 ? (
        <section className="mt-16 border-t border-[var(--sf-line)] pt-10">
          <p className="sf-eyebrow">Goes well with</p>
          <div className="mt-5 grid gap-6 sm:grid-cols-2">
            {related.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                currency={data.currency}
                openProduct={(slug) => go("product", { product: slug })}
                addToCart={(entry) => addToCart(entry)}
              />
            ))}
          </div>
        </section>
      ) : null}
      {preview ? (
        <p className="mt-8 text-xs text-[var(--sf-muted)]">
          Preview mode: bag and checkout are simulated for design review.
        </p>
      ) : null}
    </div>
  );
}

function CartView({
  data,
  lines,
  totals,
  setLineQuantity,
  go,
  openProduct,
}: {
  data: StorefrontData;
  lines: StorefrontCartLine[];
  totals: ReturnType<typeof cartTotals>;
  setLineQuantity: (index: number, quantity: number) => void;
  go: (view: ViewName) => void;
  openProduct: (slug: string) => void;
}) {
  if (lines.length === 0) {
    return (
      <EmptyState
        title="Your bag is empty."
        body="Start with something from the grill, or take a look at what is cooking today."
        action="Explore the menu"
        onAction={() => go("home")}
      />
    );
  }
  const freeRemaining = totals.freeDeliveryRemainingMinor;
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <button
        type="button"
        onClick={() => go("home")}
        className="sf-link mb-6 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--sf-muted)]"
      >
        <span aria-hidden>←</span> Keep browsing
      </button>
      <div className="grid gap-10 lg:grid-cols-[1.3fr_0.7fr]">
        <section>
          <p className="sf-eyebrow">Your order</p>
          <h1 className="sf-display mt-2 text-4xl sm:text-5xl">Your bag.</h1>
          <div className="mt-8 divide-y divide-[var(--sf-line)] border-y border-[var(--sf-line)]">
            {lines.map((line, index) => {
              const product = data.products.find((item) => item.id === line.productId);
              if (!product) return null;
              const variant = product.variants.find((item) => item.id === line.variantId);
              const price = variant?.priceMinor ?? product.priceMinor;
              return (
                <div key={`${line.productId}-${line.variantId}`} className="flex gap-4 py-5">
                  <button
                    type="button"
                    className="sf-product-image h-24 w-24 shrink-0 overflow-hidden rounded-xl sm:h-28 sm:w-28"
                    onClick={() => openProduct(product.slug)}
                    aria-label={`View ${product.name}`}
                  >
                    <StorefrontImage
                      src={product.image}
                      alt={product.name}
                      label={product.name}
                      className="h-full w-full"
                    />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <button
                          type="button"
                          className="sf-serif text-left text-xl"
                          onClick={() => openProduct(product.slug)}
                        >
                          {product.name}
                        </button>
                        <p className="mt-1 text-xs text-[var(--sf-muted)]">
                          {variant?.name ?? "Standard"}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold">
                        {formatMoney(price * line.quantity, data.currency)}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <div className="flex items-center rounded-full border border-[var(--sf-line)]">
                        <button
                          type="button"
                          className="grid h-9 w-9 place-items-center"
                          aria-label={`Decrease ${product.name} quantity`}
                          onClick={() => setLineQuantity(index, line.quantity - 1)}
                        >
                          −
                        </button>
                        <span className="w-7 text-center text-xs font-semibold">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          className="grid h-9 w-9 place-items-center"
                          aria-label={`Increase ${product.name} quantity`}
                          onClick={() => setLineQuantity(index, line.quantity + 1)}
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        className="text-xs text-[var(--sf-muted)] underline-offset-4 hover:underline"
                        onClick={() => setLineQuantity(index, 0)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--sf-muted)]">
            <span>
              {data.delivery.available
                ? data.brand.deliveryNote
                : data.delivery.serviceEnabled
                  ? deliveryAvailabilityMessage(data.delivery)
                  : data.delivery.collectionEnabled
                    ? collectionAvailabilityMessage(data.delivery)
                    : "Ordering details are shown at checkout."}
            </span>
            <button
              type="button"
              className="sf-link font-medium text-[var(--sf-ink)]"
              onClick={() => go("home")}
            >
              Add more dishes
            </button>
          </div>
        </section>

        <aside className="sf-card h-fit p-5 sm:p-6">
          <h2 className="sf-serif text-2xl">Order summary</h2>
          {data.delivery.available && data.delivery.freeDeliveryThresholdMinor !== null ? (
            <div className="mt-4 rounded-xl bg-[var(--sf-accent-soft)] p-3">
              <div className="h-1.5 overflow-hidden rounded-full bg-white/70">
                <div
                  className="h-full rounded-full bg-[var(--sf-accent)] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      (data.delivery.freeDeliveryThresholdMinor > 0
                        ? totals.subtotalMinor / data.delivery.freeDeliveryThresholdMinor
                        : 1) * 100,
                    )}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-xs text-[var(--sf-ink)]">
                {freeRemaining > 0
                  ? `Add ${formatMoney(freeRemaining, data.currency)} more for free delivery.`
                  : "You have unlocked free delivery."}
              </p>
            </div>
          ) : null}
          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--sf-muted)]">Subtotal</dt>
              <dd>{formatMoney(totals.subtotalMinor, data.currency)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--sf-muted)]">Delivery</dt>
              <dd>
                {data.delivery.available
                  ? totals.deliveryFeeMinor === 0
                    ? "Free"
                    : formatMoney(totals.deliveryFeeMinor, data.currency)
                  : data.delivery.collectionEnabled
                    ? "Collection"
                    : "Unavailable"}
              </dd>
            </div>
            <div className="sf-rule my-3" />
            <div className="flex justify-between text-base font-semibold">
              <dt>Total</dt>
              <dd>{formatMoney(totals.totalMinor, data.currency)}</dd>
            </div>
          </dl>
          <button
            type="button"
            className="sf-btn sf-btn-primary mt-6 w-full py-3.5"
            onClick={() => go("checkout")}
          >
            Continue to checkout
          </button>
          {data.delivery.collectionEnabled ? (
            <p className="mt-3 text-center text-xs leading-relaxed text-[var(--sf-muted)]">
              {data.brand.collectionNote}
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function CheckoutView({
  data,
  lines,
  totals,
  checkoutMode,
  go,
  onPlaced,
}: {
  data: StorefrontData;
  lines: StorefrontCartLine[];
  totals: ReturnType<typeof cartTotals>;
  checkoutMode: boolean;
  go: (view: ViewName, extra?: Record<string, string | undefined>) => void;
  onPlaced: (order: OrderView) => void;
}) {
  const privacyPolicy = data.policies.find((policy) => policy.policyType === "privacy");
  const termsPolicy = data.policies.find((policy) => policy.policyType === "terms");
  const initialCoverageStateId = checkoutMode
    ? (data.geography.states[0]?.id ?? "")
    : (data.delivery.coverageAreas.find((area) => area.stateId)?.stateId ?? "");
  const [method, setMethod] = useState<"delivery" | "collection">(
    checkoutMode || data.delivery.available
      ? "delivery"
      : data.delivery.collectionEnabled && data.delivery.collectionPointId
        ? "collection"
        : "delivery",
  );
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [line1, setLine1] = useState("");
  const [stateId, setStateId] = useState(initialCoverageStateId);
  const [lgaId, setLgaId] = useState("");
  const [localityId, setLocalityId] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [paymentOptions, setPaymentOptions] = useState<CheckoutPaymentOptions | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<StorefrontPaymentMethod>("not_required");
  const [selectedProvider, setSelectedProvider] = useState<string | null>(null);

  useEffect(() => {
    if (checkoutMode) return;
    let active = true;
    const fulfilmentMethod = method;
    fetch(
      `/api/store/${encodeURIComponent(data.slug)}/payments/checkout-options?currencyCode=${encodeURIComponent(data.currency)}&fulfilmentMethod=${encodeURIComponent(fulfilmentMethod)}`,
    )
      .then(async (response) => {
        const body = (await response.json()) as CheckoutPaymentOptions;
        if (!response.ok) throw new Error("Payment options unavailable.");
        if (!active) return;
        setPaymentOptions(body);
        const preferred =
          body.methods.find((entry) => entry === "online_prepaid") ??
          body.methods.find((entry) => entry.startsWith("cash_on")) ??
          body.methods[0] ??
          "not_required";
        setPaymentMethod(preferred as StorefrontPaymentMethod);
        const provider =
          body.onlineProviders.find((entry) => entry.isPreferred) ?? body.onlineProviders[0];
        setSelectedProvider(provider?.providerKey ?? null);
      })
      .catch(() => {
        if (active) {
          setPaymentOptions({
            paymentsEnabled: false,
            codAllowed: false,
            methods: ["not_required"],
            onlineProviders: [],
          });
          setPaymentMethod("not_required");
        }
      });
    return () => {
      active = false;
    };
  }, [checkoutMode, data.currency, data.slug, method]);

  const coverage = eligibleCoverageGeography(
    data.geography,
    data.delivery.coverageAreas,
    { stateId, lgaId, localityId },
    checkoutMode,
  );
  const canDeliver = checkoutMode ? true : data.delivery.available && coverage.states.length > 0;
  const canCollect = Boolean(data.delivery.collectionEnabled && data.delivery.collectionPointId);
  const deliveryMessage =
    data.delivery.available && coverage.states.length === 0
      ? "Delivery coverage geography is not loaded."
      : deliveryAvailabilityMessage(data.delivery);
  const collectionMessage = collectionAvailabilityMessage(data.delivery);
  const deliverySlotLabels = formatDeliverySlots(data.delivery.slots);
  const collectionPoint =
    data.delivery.collectionPoints.find((point) => point.id === data.delivery.collectionPointId) ??
    data.delivery.collectionPoints[0] ??
    null;
  const addressCovered = checkoutMode || coverage.covered;
  const lgas = coverage.lgas;
  const localities = coverage.localities;

  if (lines.length === 0) {
    return (
      <EmptyState
        title="Nothing to check out yet."
        body="Add a dish or two to your bag, then come back here."
        action="Open the menu"
        onAction={() => go("home")}
      />
    );
  }

  async function placeOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!fullName.trim() || !phone.trim()) {
      setError("Please add your name and phone number.");
      return;
    }
    if (!privacyPolicy || !privacyAccepted) {
      setError("Please accept the privacy notice to place an order.");
      return;
    }
    if (method === "delivery") {
      if (!canDeliver) {
        setError(deliveryMessage || "Delivery is not available.");
        return;
      }
      if (!line1.trim() || !stateId) {
        setError("Please add a delivery address.");
        return;
      }
      if (!checkoutMode && !addressCovered) {
        setError(
          coverage.coverageHint || "This address is outside the configured delivery coverage.",
        );
        return;
      }
    } else if (!canCollect) {
      setError(collectionMessage || "Collection is not available.");
      return;
    }
    const consents = [
      { policyVersionId: privacyPolicy.id, consentType: "privacy", granted: true },
      ...(termsPolicy && termsAccepted
        ? [{ policyVersionId: termsPolicy.id, consentType: "terms", granted: true }]
        : []),
    ];
    setLoading(true);
    try {
      if (checkoutMode) {
        const reference = `PREVIEW-${Date.now().toString(36).toUpperCase()}`;
        onPlaced({
          reference,
          status: "pending",
          paymentStatus: "not_required",
          currencyCode: data.currency,
          subtotalMinor: totals.subtotalMinor,
          deliveryFeeMinor: method === "delivery" ? totals.deliveryFeeMinor : 0,
          totalMinor: method === "delivery" ? totals.totalMinor : totals.subtotalMinor,
          fulfilmentMethod: method,
          placedAt: new Date().toISOString(),
          contactName: fullName,
          lines: lines.flatMap((line) => {
            const product = data.products.find((item) => item.id === line.productId);
            if (!product) return [];
            const variant = product.variants.find((item) => item.id === line.variantId);
            const unit = variant?.priceMinor ?? product.priceMinor;
            return [
              {
                productName: product.name,
                variantName: variant?.name ?? "Standard",
                quantity: line.quantity,
                unitPriceMinor: unit,
                lineTotalMinor: unit * line.quantity,
              },
            ];
          }),
        });
        return;
      }

      const items = lines.map((line) => ({
        productId: line.productId,
        variantId: line.variantId,
        quantity: line.quantity,
      }));
      const fulfilment =
        method === "delivery"
          ? {
              method: "delivery",
              address: {
                recipientName: fullName,
                phone,
                line1,
                stateId,
                ...(lgaId ? { lgaId } : {}),
                ...(localityId ? { localityId } : {}),
              },
            }
          : {
              method: "collection",
              collectionPointId: data.delivery.collectionPointId,
            };
      const quoteResponse = await fetch(`/api/store/${encodeURIComponent(data.slug)}/quote`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items, fulfilment }),
      });
      const quote = (await quoteResponse.json()) as { id?: string; message?: string };
      if (!quoteResponse.ok || !quote.id) throw new Error(quote.message ?? "Quote failed.");
      const idempotencyKey =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `order-${Date.now()}`;
      const orderResponse = await fetch(`/api/store/${encodeURIComponent(data.slug)}/order`, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
        body: JSON.stringify({
          quoteId: quote.id,
          customer: {
            fullName,
            phone,
            ...(email.trim() ? { email: email.trim() } : {}),
          },
          consents,
          paymentMethod,
        }),
      });
      const order = (await orderResponse.json()) as OrderView & { message?: string };
      if (!orderResponse.ok) throw new Error(order.message ?? "Order could not be placed.");

      if (paymentMethod === "online_prepaid") {
        const intentKey =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `pay-${Date.now()}`;
        const intentResponse = await fetch(
          `/api/store/${encodeURIComponent(data.slug)}/payments/intents`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "idempotency-key": intentKey,
            },
            body: JSON.stringify({
              orderReference: order.reference,
              checkoutMode: "inline",
              paymentMethod: "card",
              ...(selectedProvider ? { selectedProvider } : {}),
            }),
          },
        );
        const intent = (await intentResponse.json()) as OrderView & {
          providerReference?: string;
          status?: string;
          message?: string;
          customerAction?: { mock?: boolean; authorizeUrl?: string };
        };
        if (!intentResponse.ok) {
          throw new Error(intent.message ?? "Online payment could not be started. Your order is saved.");
        }
        onPlaced({
          ...order,
          paymentMethod,
          paymentIntentReference: intent.providerReference,
          paymentIntentStatus: intent.status,
          paymentStatus: order.paymentStatus ?? "pending",
        });
        return;
      }

      onPlaced({ ...order, paymentMethod });
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "The order could not be placed. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <button
        type="button"
        onClick={() => go("cart")}
        className="sf-link mb-6 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--sf-muted)]"
      >
        <span aria-hidden>←</span> Back to bag
      </button>
      <div className="grid gap-10 lg:grid-cols-[1.15fr_0.85fr]">
        <form onSubmit={placeOrder} className="space-y-8">
          <div>
            <p className="sf-eyebrow">Checkout</p>
            <h1 className="sf-display mt-2 text-4xl sm:text-5xl">Almost at the table.</h1>
            {checkoutMode ? (
              <p className="mt-4 rounded-xl border border-[var(--sf-accent)]/25 bg-[var(--sf-accent-soft)] p-3 text-sm text-[var(--sf-ink)]">
                This is a {data.demo ? "sample" : "preview"} checkout. Placing the order shows the
                confirmation journey only; no real order or payment is created.
              </p>
            ) : !canDeliver && !canCollect ? (
              <p
                role="status"
                className="mt-4 rounded-xl border border-[var(--sf-line-strong)] bg-[var(--sf-surface)] p-3 text-sm text-[var(--sf-ink)]"
              >
                Online ordering is not open yet. {deliveryMessage} {collectionMessage}
              </p>
            ) : null}
          </div>

          <fieldset>
            <legend className="sf-label">How would you like it?</legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={!canDeliver}
                onClick={() => setMethod("delivery")}
                className={`rounded-2xl border p-4 text-left ${
                  method === "delivery"
                    ? "border-[var(--sf-ink)] bg-[var(--sf-surface)]"
                    : "border-[var(--sf-line)]"
                } ${!canDeliver ? "cursor-not-allowed opacity-45" : ""}`}
              >
                <span className="block text-sm font-semibold">Delivery</span>
                <span className="mt-1 block text-xs text-[var(--sf-muted)]">
                  {canDeliver
                    ? `${formatMoney(data.delivery.feeMinor, data.currency)} · ${data.delivery.leadTimeMinutes || 35} min`
                    : deliveryMessage || "Delivery is not available."}
                </span>
              </button>
              <button
                type="button"
                disabled={!canCollect}
                onClick={() => setMethod("collection")}
                className={`rounded-2xl border p-4 text-left ${
                  method === "collection"
                    ? "border-[var(--sf-ink)] bg-[var(--sf-surface)]"
                    : "border-[var(--sf-line)]"
                } ${!canCollect ? "cursor-not-allowed opacity-45" : ""}`}
              >
                <span className="block text-sm font-semibold">Collection</span>
                <span className="mt-1 block text-xs text-[var(--sf-muted)]">
                  {canCollect ? data.brand.collectionNote : collectionMessage}
                </span>
              </button>
            </div>
            {method === "collection" && canCollect ? (
              <div className="mt-3 rounded-xl border border-[var(--sf-line)] bg-[var(--sf-surface)] p-3 text-xs leading-relaxed text-[var(--sf-ink)]">
                {collectionPoint ? (
                  <>
                    <strong className="block text-sm">Collect from {collectionPoint.name}</strong>
                    <span>{collectionPoint.addressLine}</span>
                    {collectionPoint.instructions ? (
                      <span className="mt-1 block text-[var(--sf-muted)]">
                        {collectionPoint.instructions}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span>{data.brand.collectionNote}</span>
                )}
              </div>
            ) : null}
            {method === "delivery" && canDeliver && deliverySlotLabels.length > 0 ? (
              <p className="mt-3 rounded-xl border border-[var(--sf-line)] bg-[var(--sf-surface)] p-3 text-xs leading-relaxed text-[var(--sf-muted)]">
                Available delivery slots: {deliverySlotLabels.slice(0, 4).join(" · ")}
                {deliverySlotLabels.length > 4 ? ` +${deliverySlotLabels.length - 4} more` : ""}
              </p>
            ) : null}
          </fieldset>

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="sf-label col-span-full">Your details</legend>
            <div>
              <label htmlFor="sf-name" className="sf-label">
                Full name
              </label>
              <input
                id="sf-name"
                className="sf-input"
                autoComplete="name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="sf-phone" className="sf-label">
                Phone
              </label>
              <input
                id="sf-phone"
                className="sf-input"
                autoComplete="tel"
                inputMode="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="sf-email" className="sf-label">
                Email <span className="normal-case tracking-normal">(optional)</span>
              </label>
              <input
                id="sf-email"
                className="sf-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
          </fieldset>

          {method === "delivery" && canDeliver ? (
            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="sf-label col-span-full">Delivery address</legend>
              <p className="sm:col-span-2 text-xs text-[var(--sf-muted)]">
                Only states, LGAs and areas with configured delivery coverage are listed.
              </p>
              {coverage.states.length > 0 ? (
                <>
                  <div>
                    <label htmlFor="sf-state" className="sf-label">
                      State
                    </label>
                    <select
                      id="sf-state"
                      className="sf-select"
                      value={stateId}
                      onChange={(event) => {
                        setStateId(event.target.value);
                        setLgaId("");
                        setLocalityId("");
                      }}
                    >
                      {coverage.states.map((state) => (
                        <option key={state.id} value={state.id}>
                          {state.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="sf-lga" className="sf-label">
                      Local government area
                      {coverage.requiresLga ? (
                        <span className="normal-case tracking-normal">
                          {" "}
                          (required for coverage)
                        </span>
                      ) : null}
                    </label>
                    <select
                      id="sf-lga"
                      className="sf-select"
                      value={lgaId}
                      onChange={(event) => {
                        setLgaId(event.target.value);
                        setLocalityId("");
                      }}
                      required={coverage.requiresLga}
                    >
                      <option value="">Select LGA</option>
                      {lgas.map((lga) => (
                        <option key={lga.id} value={lga.id}>
                          {lga.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {localities.length > 0 ? (
                    <div className="sm:col-span-2">
                      <label htmlFor="sf-locality" className="sf-label">
                        Town / area
                        {coverage.requiresLocality ? (
                          <span className="normal-case tracking-normal">
                            {" "}
                            (required for coverage)
                          </span>
                        ) : null}
                      </label>
                      <select
                        id="sf-locality"
                        className="sf-select"
                        value={localityId}
                        onChange={(event) => setLocalityId(event.target.value)}
                        required={coverage.requiresLocality}
                      >
                        <option value="">Select area</option>
                        {localities.map((locality) => (
                          <option key={locality.id} value={locality.id}>
                            {locality.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="sm:col-span-2 rounded-xl border border-[var(--sf-line)] p-3 text-xs text-[var(--sf-muted)]">
                  An authoritative delivery geography is not configured yet. Choose collection if
                  available, or ask the business to complete coverage.
                </p>
              )}
              {!checkoutMode && !addressCovered ? (
                <p
                  role="status"
                  className="sm:col-span-2 rounded-xl border border-[var(--sf-line-strong)] bg-[var(--sf-surface)] p-3 text-xs text-[var(--sf-ink)]"
                >
                  {coverage.coverageHint ||
                    "This address is outside the configured delivery coverage."}
                </p>
              ) : null}
              <div className="sm:col-span-2">
                <label htmlFor="sf-line1" className="sf-label">
                  Street address
                </label>
                <input
                  id="sf-line1"
                  className="sf-input"
                  autoComplete="street-address"
                  value={line1}
                  onChange={(event) => setLine1(event.target.value)}
                  required={method === "delivery"}
                />
              </div>
            </fieldset>
          ) : null}

          {!checkoutMode && paymentOptions && paymentOptions.methods.length > 0 ? (
            <fieldset className="space-y-3">
              <legend className="sf-label">Payment</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {paymentOptions.methods.includes("online_prepaid") ? (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("online_prepaid")}
                    className={`rounded-2xl border p-4 text-left ${
                      paymentMethod === "online_prepaid"
                        ? "border-[var(--sf-ink)] bg-[var(--sf-surface)]"
                        : "border-[var(--sf-line)]"
                    }`}
                  >
                    <span className="block text-sm font-semibold">Pay online now</span>
                    <span className="mt-1 block text-xs text-[var(--sf-muted)]">
                      Card or bank via{" "}
                      {paymentOptions.onlineProviders.find((p) => p.isPreferred)?.displayName ??
                        paymentOptions.onlineProviders[0]?.displayName ??
                        "your business provider"}
                    </span>
                  </button>
                ) : null}
                {paymentOptions.methods.includes("cash_on_delivery") && method === "delivery" ? (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("cash_on_delivery")}
                    className={`rounded-2xl border p-4 text-left ${
                      paymentMethod === "cash_on_delivery"
                        ? "border-[var(--sf-ink)] bg-[var(--sf-surface)]"
                        : "border-[var(--sf-line)]"
                    }`}
                  >
                    <span className="block text-sm font-semibold">Cash on delivery</span>
                    <span className="mt-1 block text-xs text-[var(--sf-muted)]">
                      Pay when your order arrives.
                    </span>
                  </button>
                ) : null}
                {paymentOptions.methods.includes("cash_on_collection") && method === "collection" ? (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("cash_on_collection")}
                    className={`rounded-2xl border p-4 text-left ${
                      paymentMethod === "cash_on_collection"
                        ? "border-[var(--sf-ink)] bg-[var(--sf-surface)]"
                        : "border-[var(--sf-line)]"
                    }`}
                  >
                    <span className="block text-sm font-semibold">Pay on collection</span>
                    <span className="mt-1 block text-xs text-[var(--sf-muted)]">
                      Pay at the collection point.
                    </span>
                  </button>
                ) : null}
                {paymentOptions.methods.includes("not_required") ? (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("not_required")}
                    className={`rounded-2xl border p-4 text-left ${
                      paymentMethod === "not_required"
                        ? "border-[var(--sf-ink)] bg-[var(--sf-surface)]"
                        : "border-[var(--sf-line)]"
                    }`}
                  >
                    <span className="block text-sm font-semibold">No online payment</span>
                    <span className="mt-1 block text-xs text-[var(--sf-muted)]">
                      The business will confirm payment separately.
                    </span>
                  </button>
                ) : null}
              </div>
              {paymentMethod === "online_prepaid" && paymentOptions.onlineProviders.length > 1 ? (
                <label className="block text-sm">
                  <span className="sf-label">Provider</span>
                  <select
                    className="sf-input mt-2"
                    value={selectedProvider ?? ""}
                    onChange={(event) => setSelectedProvider(event.target.value)}
                  >
                    {paymentOptions.onlineProviders.map((provider) => (
                      <option key={provider.providerKey} value={provider.providerKey}>
                        {provider.displayName}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <p className="text-xs leading-relaxed text-[var(--sf-muted)]">
                POS or terminal payments are confirmed by your provider or staff — this checkout does
                not mark an order paid from the browser.
              </p>
            </fieldset>
          ) : null}

          <fieldset className="space-y-3">
            <legend className="sf-label">Consent</legend>
            {!privacyPolicy ? (
              <p className="rounded-xl border border-[#e7c7a0] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
                The business has not published a privacy policy version yet. Orders are disabled
                until one is active.
              </p>
            ) : null}
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[var(--sf-accent)]"
                checked={privacyAccepted}
                onChange={(event) => setPrivacyAccepted(event.target.checked)}
              />
              <span>
                I have read the{" "}
                <a
                  className="underline"
                  href={privacyPolicy?.documentUrl ?? "#"}
                  target="_blank"
                  rel="noreferrer"
                >
                  privacy notice
                </a>{" "}
                (version {privacyPolicy?.version ?? "pending"}) and agree to the use of my details
                for this order.
              </span>
            </label>
            {termsPolicy ? (
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-[var(--sf-accent)]"
                  checked={termsAccepted}
                  onChange={(event) => setTermsAccepted(event.target.checked)}
                />
                <span>I also accept the terms.</span>
              </label>
            ) : null}
          </fieldset>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            className="sf-btn sf-btn-primary w-full py-4"
            disabled={
              loading ||
              !privacyPolicy ||
              !privacyAccepted ||
              lines.length === 0 ||
              (method === "delivery" ? !canDeliver || !addressCovered : !canCollect)
            }
          >
            {loading
              ? "Preparing your order…"
              : checkoutMode
                ? `Preview order · ${formatMoney(method === "delivery" ? totals.totalMinor : totals.subtotalMinor, data.currency)}`
                : `Place order · ${formatMoney(method === "delivery" ? totals.totalMinor : totals.subtotalMinor, data.currency)}`}
          </button>
        </form>

        <aside className="sf-card h-fit p-5 sm:p-6">
          <h2 className="sf-serif text-2xl">Your order</h2>
          <ul className="mt-5 space-y-3 border-b border-[var(--sf-line)] pb-5">
            {lines.map((line) => {
              const product = data.products.find((item) => item.id === line.productId);
              if (!product) return null;
              const variant = product.variants.find((item) => item.id === line.variantId);
              const unit = variant?.priceMinor ?? product.priceMinor;
              return (
                <li
                  key={`${line.productId}-${line.variantId}`}
                  className="flex justify-between gap-4 text-sm"
                >
                  <span>
                    <span className="font-medium">
                      {line.quantity} × {product.name}
                    </span>
                    {variant ? (
                      <span className="mt-0.5 block text-xs text-[var(--sf-muted)]">
                        {variant.name}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0">
                    {formatMoney(unit * line.quantity, data.currency)}
                  </span>
                </li>
              );
            })}
          </ul>
          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--sf-muted)]">Subtotal</dt>
              <dd>{formatMoney(totals.subtotalMinor, data.currency)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--sf-muted)]">Delivery</dt>
              <dd>
                {method === "collection"
                  ? "Collection"
                  : !canDeliver
                    ? "Unavailable"
                    : totals.deliveryFeeMinor === 0
                      ? "Free"
                      : formatMoney(totals.deliveryFeeMinor, data.currency)}
              </dd>
            </div>
            <div className="sf-rule my-2" />
            <div className="flex justify-between text-base font-semibold">
              <dt>Total</dt>
              <dd>
                {formatMoney(
                  method === "delivery" ? totals.totalMinor : totals.subtotalMinor,
                  data.currency,
                )}
              </dd>
            </div>
          </dl>
          <p className="mt-5 text-xs leading-relaxed text-[var(--sf-muted)]">
            {method === "collection"
              ? data.brand.collectionNote
              : data.delivery.available
                ? data.brand.deliveryNote
                : deliveryAvailabilityMessage(data.delivery)}
            {method === "delivery" && data.delivery.available
              ? ". Times are estimates and may vary during peak service."
              : "."}
          </p>
        </aside>
      </div>
    </div>
  );
}

function ConfirmationView({
  data,
  order,
  reference,
  checkoutMode,
  go,
}: {
  data: StorefrontData;
  order: OrderView | null;
  reference: string | null;
  checkoutMode: boolean;
  go: (view: ViewName, extra?: Record<string, string | undefined>) => void;
}) {
  const [fetched, setFetched] = useState<OrderView | null>(order);
  const [loading, setLoading] = useState(false);
  const active = fetched ?? order;

  useEffect(() => {
    if (checkoutMode || !reference) return;
    let cancelled = false;
    const pull = async () => {
      const response = await fetch(
        `/api/store/${encodeURIComponent(data.slug)}/order/${encodeURIComponent(reference)}`,
      );
      const body = (await response.json()) as OrderView & { message?: string };
      if (!response.ok) throw new Error(body.message ?? "Order unavailable.");
      if (cancelled) return;
      setFetched((prev) => ({ ...(prev ?? {}), ...body, reference: body.reference ?? reference }));
    };

    setLoading(true);
    pull()
      .catch(() => {
        /* keep placed order snapshot if poll fails */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const pollTimer = setInterval(() => {
      void pull().catch(() => {});
    }, 4000);

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
    };
  }, [checkoutMode, data.slug, reference]);

  useEffect(() => {
    if (!active?.paymentIntentReference || checkoutMode) return;
    let cancelled = false;
    const timer = setInterval(() => {
      void fetch(
        `/api/store/${encodeURIComponent(data.slug)}/payments/intents/${encodeURIComponent(active.paymentIntentReference!)}`,
      )
        .then(async (response) => {
          const body = (await response.json()) as { status?: string };
          if (!response.ok || cancelled) return;
          setFetched((prev) =>
            prev
              ? {
                  ...prev,
                  paymentIntentStatus: body.status ?? prev.paymentIntentStatus,
                }
              : prev,
          );
        })
        .catch(() => {});
    }, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active?.paymentIntentReference, checkoutMode, data.slug]);

  if (!active) {
    return (
      <EmptyState
        title="Order confirmation unavailable."
        body="If you placed an order, use your confirmation link to track it. Otherwise, start a new order."
        action="Back to the menu"
        onAction={() => go("home")}
      />
    );
  }
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-20">
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[var(--sf-accent-soft)] text-2xl text-[var(--sf-accent)]">
          ✓
        </span>
        <p className="sf-eyebrow mt-6">
          {checkoutMode ? "Preview confirmation" : "Order confirmed"}
        </p>
        <h1 className="sf-display mt-3 text-4xl sm:text-6xl">
          Thank you{active.contactName ? `, ${active.contactName.split(" ")[0]}` : ""}.
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[var(--sf-muted)]">
          {checkoutMode
            ? "This is a design preview. No order has been placed and no payment has been taken."
            : "The kitchen has your order. We will confirm it shortly and you can follow progress with your reference."}
        </p>
      </div>
      <div className="sf-card mt-8 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sf-line)] p-5">
          <div>
            <p className="sf-label">Reference</p>
            <p className="font-mono text-sm font-semibold">{active.reference}</p>
          </div>
          <div className="text-right">
            <p className="sf-label">Order status</p>
            <p className="text-sm font-semibold capitalize">{active.status.replaceAll("_", " ")}</p>
            <p className="sf-label mt-3">Payment</p>
            <p className="text-sm font-semibold capitalize">
              {(active.paymentStatus ?? "pending").replaceAll("_", " ")}
            </p>
            {loading ? (
              <p className="mt-1 text-xs text-[var(--sf-muted)]">Refreshing from server…</p>
            ) : null}
            {active.paymentIntentStatus && active.paymentStatus !== "paid" ? (
              <p className="mt-1 text-xs text-[var(--sf-muted)]">
                Provider: {active.paymentIntentStatus.replaceAll("_", " ")}
              </p>
            ) : null}
          </div>
        </div>
        <ul className="space-y-3 p-5">
          {active.lines.map((line, index) => (
            <li key={`${line.productName}-${index}`} className="flex justify-between gap-4 text-sm">
              <span>
                <span className="font-medium">
                  {line.quantity} × {line.productName}
                </span>
                <span className="mt-0.5 block text-xs text-[var(--sf-muted)]">
                  {line.variantName}
                </span>
              </span>
              <span>{formatMoney(line.lineTotalMinor, active.currencyCode)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-2 border-t border-[var(--sf-line)] p-5 text-sm">
          <div className="flex justify-between">
            <dt className="text-[var(--sf-muted)]">Subtotal</dt>
            <dd>{formatMoney(active.subtotalMinor, active.currencyCode)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--sf-muted)]">
              {active.fulfilmentMethod === "collection" ? "Collection" : "Delivery"}
            </dt>
            <dd>
              {active.deliveryFeeMinor === 0
                ? "Free"
                : formatMoney(active.deliveryFeeMinor, active.currencyCode)}
            </dd>
          </div>
          <div className="flex justify-between text-base font-semibold">
            <dt>Total</dt>
            <dd>{formatMoney(active.totalMinor, active.currencyCode)}</dd>
          </div>
        </dl>
      </div>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          className="sf-btn sf-btn-primary"
          onClick={() => go("tracking", { reference: active.reference })}
        >
          Track this order
        </button>
        <button type="button" className="sf-btn sf-btn-light" onClick={() => go("home")}>
          Back to menu
        </button>
      </div>
      <p className="mt-6 text-center text-xs text-[var(--sf-muted)]">
        {data.brand.name} · {data.brand.address}
      </p>
    </div>
  );
}

function TrackingView({
  data,
  order,
  reference,
  checkoutMode,
  go,
}: {
  data: StorefrontData;
  order: OrderView | null;
  reference: string | null;
  checkoutMode: boolean;
  go: (view: ViewName) => void;
}) {
  const [fetched, setFetched] = useState<OrderView | null>(order);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (order) {
      setFetched(order);
      return;
    }
    if (!reference || checkoutMode) return;
    let active = true;
    setLoading(true);
    fetch(`/api/store/${encodeURIComponent(data.slug)}/order/${encodeURIComponent(reference)}`)
      .then(async (response) => {
        const body = (await response.json()) as OrderView & { message?: string };
        if (!response.ok) throw new Error(body.message ?? "Order could not be loaded.");
        if (active) setFetched(body);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Order unavailable.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [order, reference, checkoutMode, data.slug]);

  const active = fetched;
  if (!active && !loading) {
    return (
      <EmptyState
        title="We could not find that order."
        body={error || "Use the tracking link from your confirmation, or start a new order."}
        action="Back to the menu"
        onAction={() => go("home")}
      />
    );
  }
  const statuses = ["pending", "confirmed", "preparing", "ready", "out_for_delivery", "completed"];
  const currentIndex = active ? statuses.indexOf(active.status) : 0;
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-20">
      <button
        type="button"
        onClick={() => go("home")}
        className="sf-link mb-6 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--sf-muted)]"
      >
        <span aria-hidden>←</span> Back to menu
      </button>
      <p className="sf-eyebrow">Order tracking</p>
      <h1 className="sf-display mt-2 text-4xl sm:text-5xl">
        {loading ? "Fetching your order…" : `Order ${active?.reference ?? ""}`}
      </h1>
      {active ? (
        <>
          <div className="sf-card mt-8 p-5 sm:p-7">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="sf-label">Current status</p>
                <p className="sf-serif text-2xl capitalize">{active.status.replaceAll("_", " ")}</p>
              </div>
              <span className="rounded-full bg-[var(--sf-accent-soft)] px-3 py-1.5 text-xs font-semibold">
                {checkoutMode ? "Preview" : "Live"}
              </span>
            </div>
            <ol className="mt-7 grid gap-3">
              {statuses.map((status, index) => (
                <li key={status} className="flex items-center gap-3 text-sm">
                  <span
                    className={`grid h-6 w-6 place-items-center rounded-full text-[0.65rem] font-semibold ${
                      index <= currentIndex
                        ? "bg-[var(--sf-ink)] text-[var(--sf-surface)]"
                        : "border border-[var(--sf-line-strong)] text-[var(--sf-muted)]"
                    }`}
                  >
                    {index <= currentIndex ? "✓" : index + 1}
                  </span>
                  <span
                    className={index <= currentIndex ? "font-medium" : "text-[var(--sf-muted)]"}
                  >
                    {status.replaceAll("_", " ")}
                  </span>
                </li>
              ))}
            </ol>
            <div className="sf-rule my-6" />
            <ul className="space-y-2 text-sm">
              {active.lines.map((line, index) => (
                <li key={`${line.productName}-${index}`} className="flex justify-between gap-4">
                  <span>
                    {line.quantity} × {line.productName}
                  </span>
                  <span>{formatMoney(line.lineTotalMinor, active.currencyCode)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-between border-t border-[var(--sf-line)] pt-4 text-sm font-semibold">
              <span>Total</span>
              <span>{formatMoney(active.totalMinor, active.currencyCode)}</span>
            </div>
          </div>
          <p className="mt-4 text-xs text-[var(--sf-muted)]">
            {data.brand.name} · {data.brand.contactPhone || data.brand.contactEmail}
          </p>
        </>
      ) : null}
    </div>
  );
}

function EmptyState({
  title,
  body,
  action,
  onAction,
}: {
  title: string;
  body: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
      <p className="sf-eyebrow">A quiet moment</p>
      <h1 className="sf-display mt-3 text-4xl sm:text-5xl">{title}</h1>
      <p className="mt-4 text-sm leading-relaxed text-[var(--sf-muted)]">{body}</p>
      <button type="button" className="sf-btn sf-btn-primary mt-7" onClick={onAction}>
        {action}
      </button>
    </div>
  );
}

function Footer({ data, go }: { data: StorefrontData; go: (view: ViewName) => void }) {
  const privacy = data.policies.find((policy) => policy.policyType === "privacy");
  const terms = data.policies.find((policy) => policy.policyType === "terms");
  return (
    <footer className="sf-footer px-4 py-14 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-10 border-b border-white/10 pb-10 lg:grid-cols-[1.2fr_0.8fr_0.8fr]">
          <div>
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-full border border-white/30 text-xs font-semibold">
                {data.brand.logoMark}
              </span>
              <span className="sf-serif text-2xl">{data.brand.name}</span>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#cfc5b8]">
              {data.brand.description}
            </p>
            <p className="mt-4 text-xs uppercase tracking-[0.14em] text-[#9f9588]">
              {data.brand.footerNote}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9f9588]">
              Visit
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#e8dfd4]">{data.brand.address}</p>
            <p className="mt-2 text-sm text-[#cfc5b8]">{data.brand.contactPhone}</p>
            <p className="text-sm text-[#cfc5b8]">{data.brand.contactEmail}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9f9588]">
              Explore
            </p>
            <ul className="mt-3 space-y-2 text-sm text-[#e8dfd4]">
              <li>
                <button type="button" className="sf-link" onClick={() => go("home")}>
                  Menu
                </button>
              </li>
              {privacy ? (
                <li>
                  <a
                    className="sf-link"
                    href={privacy.documentUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Privacy
                  </a>
                </li>
              ) : null}
              {terms ? (
                <li>
                  <a className="sf-link" href={terms.documentUrl} target="_blank" rel="noreferrer">
                    Terms
                  </a>
                </li>
              ) : null}
              <li>
                <button type="button" className="sf-link" onClick={() => go("tracking")}>
                  Track an order
                </button>
              </li>
            </ul>
          </div>
        </div>
        <div className="flex flex-col gap-2 pt-6 text-xs text-[#9f9588] sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} {data.brand.name}
          </span>
          <span>{data.brand.instagram}</span>
        </div>
      </div>
    </footer>
  );
}

export default function StorefrontExperienceDefault(props: {
  data: StorefrontData;
  preview?: boolean;
}) {
  return <StorefrontExperience {...props} />;
}

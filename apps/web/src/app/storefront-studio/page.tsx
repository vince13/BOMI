import Link from "next/link";
import { Suspense } from "react";
import { StorefrontExperience } from "../../components/storefront/template/StorefrontExperience";
import { SAMPLE_SETUP_STOREFRONT, SAMPLE_STOREFRONT } from "../../lib/storefront-sample";
import { CompletionRing, StatusPill } from "../../components/storefront/setup/SetupPrimitives";
import { StorefrontPreviewFrame } from "../../components/storefront/setup/StorefrontPreviewFrame";
import type { SetupStep } from "../../lib/storefront-workspace.server";
import { BomiBrand } from "../../components/brand/BomiBrand";

export const dynamic = "force-dynamic";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "catalogue", label: "Catalogue" },
  { id: "delivery", label: "Delivery" },
  { id: "appearance", label: "Appearance" },
  { id: "preview", label: "Preview" },
] as const;

const SAMPLE_STEPS: SetupStep[] = [
  {
    id: "identity",
    title: "Business details",
    description: "Name, contact details and a short introduction.",
    complete: true,
    href: "/storefront-studio?section=overview",
  },
  {
    id: "appearance",
    title: "Appearance",
    description: "Choose your colours, imagery and homepage story.",
    complete: true,
    href: "/storefront-studio?section=appearance",
  },
  {
    id: "catalogue",
    title: "Catalogue",
    description: "Add products, prices and at least one published item.",
    complete: true,
    href: "/storefront-studio?section=catalogue",
  },
  {
    id: "delivery",
    title: "Delivery & collection",
    description: "Set where you deliver, what you charge and when.",
    complete: true,
    href: "/storefront-studio?section=delivery",
  },
  {
    id: "policy",
    title: "Policies",
    description: "Attach the privacy and terms version customers accept.",
    complete: true,
    href: "/storefront-studio?section=overview",
  },
  {
    id: "publish",
    title: "Publish",
    description: "Review the customer preview and publish when ready.",
    complete: false,
    href: "/storefront-studio?section=preview",
  },
];

function formatNaira(minor: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(minor / 100);
}

export default async function StorefrontStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const params = await searchParams;
  const section = SECTIONS.some((item) => item.id === params.section)
    ? (params.section as (typeof SECTIONS)[number]["id"])
    : "overview";
  return (
    <div className="bs-shell min-h-screen bg-[#f7f3ec]">
      <header className="border-b border-[#e4ddd2] bg-[#fffdf9]/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <BomiBrand href="/" variant="compact" />
            <span className="hidden h-5 w-px bg-[#e4ddd2] sm:block" />
            <span className="hidden text-sm text-[var(--bs-muted)] sm:block">
              Storefront Studio
            </span>
          </div>
          <div className="flex items-center gap-3">
            <StatusPill tone="accent">Design preview · sample data</StatusPill>
            <Link href="/store/demo" target="_blank" className="bs-btn bs-btn-primary text-xs">
              <span className="sm:hidden">Template</span>
              <span className="hidden sm:inline">Open customer template</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="bs-kicker">Storefront setup</p>
            <h1 className="bs-display mt-1 text-4xl sm:text-5xl">{SAMPLE_SETUP_STOREFRONT.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusPill tone="good">Active</StatusPill>
              <StatusPill tone="warn">Ready to publish</StatusPill>
              <span className="text-xs text-[var(--bs-muted)]">
                {SAMPLE_SETUP_STOREFRONT.businessName} · /store/{SAMPLE_SETUP_STOREFRONT.slug}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {SECTIONS.map((item) => (
              <Link
                key={item.id}
                href={`/storefront-studio?section=${item.id}`}
                className={`bs-tab ${section === item.id ? "bs-tab-active" : ""}`}
                aria-current={section === item.id ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-7 grid gap-6 lg:grid-cols-[270px_1fr]">
          <aside className="grid h-fit gap-4 lg:sticky lg:top-6">
            <section className="bs-card p-5">
              <CompletionRing steps={SAMPLE_STEPS} />
              <ol className="mt-4 grid gap-1 border-t border-[var(--bs-line)] pt-3">
                {SAMPLE_STEPS.map((step, index) => (
                  <li key={step.id}>
                    <Link href={step.href} className="bs-step items-start">
                      <span
                        className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[0.65rem] font-bold ${
                          step.complete
                            ? "bg-[#1f6b4a] text-white"
                            : "border border-[#d8cfc2] bg-white text-[#6c675f]"
                        }`}
                      >
                        {step.complete ? "✓" : index + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 text-sm font-semibold">
                          {step.title}
                          {!step.complete ? (
                            <span className="text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--bs-accent)]">
                              Next
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-[var(--bs-muted)]">
                          {step.description}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
            <section className="bs-card overflow-hidden">
              <div className="h-28 overflow-hidden bg-[#f2e4da]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={SAMPLE_STOREFRONT.brand.heroImage}
                  alt=""
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-4">
                <p className="bs-kicker">Template</p>
                <p className="mt-1 text-sm font-semibold">Editorial Warm</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
                  A structured, reusable storefront with a calm editorial rhythm.
                </p>
                <Link
                  href="/storefront-studio?section=preview"
                  className="bs-btn bs-btn-light mt-3 w-full"
                >
                  Preview storefront
                </Link>
              </div>
            </section>
          </aside>

          <div className="min-w-0">
            {section === "overview" ? <StudioOverview /> : null}
            {section === "catalogue" ? <StudioCatalogue /> : null}
            {section === "delivery" ? <StudioDelivery /> : null}
            {section === "appearance" ? <StudioAppearance /> : null}
            {section === "preview" ? (
              <StorefrontPreviewFrame>
                <Suspense fallback={<div className="min-h-[600px] bg-[#f7f3ec]" />}>
                  <StorefrontExperience data={SAMPLE_STOREFRONT} preview />
                </Suspense>
              </StorefrontPreviewFrame>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}

function StudioOverview() {
  const products = SAMPLE_STOREFRONT.products;
  return (
    <div className="grid gap-6">
      <section className="bs-card-raised flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <StatusPill tone="accent">Next step</StatusPill>
          <h2 className="bs-display mt-2 text-3xl">The table is set.</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--bs-muted)]">
            Your menu, delivery areas, policies and look are ready. Open the customer preview, check
            the details, then publish when you are happy.
          </p>
        </div>
        <Link href="/storefront-studio?section=preview" className="bs-btn bs-btn-accent px-5 py-3">
          Review & publish
        </Link>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Products", String(products.length), "4 published to this storefront"],
          ["Delivery", "1 zone", "3 areas · 4 slots scheduled"],
          ["Service", "13 windows", "Lunch, dinner and Sunday table"],
        ].map(([label, value, note]) => (
          <div key={label} className="bs-card p-4">
            <p className="bs-kicker">{label}</p>
            <p className="bs-display mt-2 text-3xl">{value}</p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">{note}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <section className="bs-card p-5 sm:p-6">
          <p className="bs-kicker">Business details</p>
          <h2 className="bs-display mt-1 text-2xl">The essentials.</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <FieldDisplay label="Store name" value={SAMPLE_SETUP_STOREFRONT.name} />
            <FieldDisplay label="Tagline" value={SAMPLE_SETUP_STOREFRONT.publicConfig.tagline} />
            <FieldDisplay
              label="Introduction"
              value={SAMPLE_STOREFRONT.brand.description}
              className="sm:col-span-2"
            />
            <FieldDisplay label="Contact email" value={SAMPLE_STOREFRONT.brand.contactEmail} />
            <FieldDisplay label="Contact phone" value={SAMPLE_STOREFRONT.brand.contactPhone} />
            <FieldDisplay
              label="Address"
              value={SAMPLE_STOREFRONT.brand.address}
              className="sm:col-span-2"
            />
          </div>
        </section>
        <section className="bs-card p-5 sm:p-6">
          <p className="bs-kicker">Publication</p>
          <h2 className="bs-display mt-1 text-2xl">Ready when you are.</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
            Your storefront is saved and previewable. Nothing is visible to customers until you
            publish. The sample preview shows the complete customer journey.
          </p>
          <div className="mt-5 rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4">
            <p className="text-sm font-semibold">Before publishing</p>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--bs-muted)]">
              <li>✓ Privacy policy version active</li>
              <li>✓ Published products with prices</li>
              <li>✓ Delivery coverage and slots</li>
              <li>○ Final visual review</li>
            </ul>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/storefront-studio?section=preview" className="bs-btn bs-btn-accent">
              Review & publish
            </Link>
            <Link href="/store/demo" target="_blank" className="bs-btn bs-btn-light">
              Open full template
            </Link>
          </div>
          <p className="mt-3 text-[0.68rem] text-[var(--bs-muted)]">
            Design preview only — this sample does not create a real storefront or order.
          </p>
        </section>
      </div>
    </div>
  );
}

function FieldDisplay({
  label,
  value,
  className = "",
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="bs-label">{label}</p>
      <div className="rounded-[0.7rem] border border-[#e4ddd2] bg-[#fbf7f0] px-3 py-2.5 text-sm">
        {value}
      </div>
    </div>
  );
}

function StudioCatalogue() {
  const products = SAMPLE_STOREFRONT.products;
  return (
    <div className="grid gap-6">
      <section className="bs-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <p className="bs-kicker">Catalogue</p>
          <h2 className="bs-display mt-1 text-3xl">The menu customers see.</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--bs-muted)]">
            Products, prices, availability and photography stay in one place. Changes appear in the
            storefront preview straight away.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill tone="neutral">{products.length} products</StatusPill>
          <StatusPill tone="good">4 published</StatusPill>
          <StatusPill tone="accent">6 images</StatusPill>
        </div>
      </section>

      <section className="bs-card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="bs-kicker">Products</p>
            <h2 className="bs-display mt-1 text-2xl">What is on the menu.</h2>
          </div>
          <Link href="/storefront-studio?section=preview" className="bs-btn bs-btn-light">
            See it live in preview
          </Link>
        </div>
        <div className="mt-5 grid gap-3">
          {products.map((product, index) => (
            <article
              key={product.id}
              className="flex flex-col gap-4 rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9] p-3 sm:flex-row sm:items-center"
            >
              <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl bg-[#f2e4da] sm:w-28">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={product.image}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="bs-display text-xl">{product.name}</h3>
                  <StatusPill tone="good">active</StatusPill>
                  <StatusPill tone={index < 4 ? "accent" : "warn"}>
                    {index < 4 ? "On storefront" : "Draft"}
                  </StatusPill>
                </div>
                <p className="mt-1 line-clamp-1 text-sm text-[var(--bs-muted)]">
                  {product.description}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--bs-muted)]">
                  <span>
                    {SAMPLE_STOREFRONT.categories.find(
                      (category) => category.slug === product.categorySlug,
                    )?.name ?? "Uncategorised"}
                  </span>
                  <span>
                    {Math.max(1, product.variants.length)} variant
                    {product.variants.length === 1 ? "" : "s"}
                  </span>
                  <span>{formatNaira(product.priceMinor)}</span>
                  <span>{product.availability.replaceAll("_", " ")}</span>
                </div>
              </div>
              <div className="shrink-0">
                <span className="bs-btn bs-btn-light px-3 py-2 text-xs">
                  {index < 4 ? "Withdraw" : "Publish"}
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="bs-card p-5 sm:p-6">
          <p className="bs-kicker">Add a product</p>
          <h2 className="bs-display mt-1 text-2xl">Something new on the menu.</h2>
          <p className="mt-2 text-sm text-[var(--bs-muted)]">
            Adding a product here prices it and publishes it to this storefront immediately.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <FieldDisplay label="Name" value="Smoked Jollof Rice" />
            <FieldDisplay label="Price (₦)" value="8,500" />
            <FieldDisplay
              label="Description"
              value="Long-grain rice slow-cooked over open flame with roasted peppers and bay."
              className="sm:col-span-2"
            />
            <FieldDisplay label="Category" value="Mains" />
            <FieldDisplay label="Prep time (minutes)" value="25" />
          </div>
          <div className="mt-5 flex justify-end">
            <span className="bs-btn bs-btn-primary opacity-80">Add & publish</span>
          </div>
        </section>
        <div className="grid gap-6">
          <section className="bs-card p-5 sm:p-6">
            <p className="bs-kicker">Categories</p>
            <h2 className="bs-display mt-1 text-2xl">Give the menu shape.</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {SAMPLE_STOREFRONT.categories.map((category) => (
                <span
                  key={category.slug}
                  className="rounded-full border border-[var(--bs-line)] bg-[#fbf7f0] px-3 py-1 text-xs"
                >
                  {category.name}
                </span>
              ))}
            </div>
          </section>
          <section className="bs-card p-5 sm:p-6">
            <p className="bs-kicker">Service periods</p>
            <h2 className="bs-display mt-1 text-2xl">When the kitchen is serving.</h2>
            <ul className="mt-4 space-y-2 text-sm">
              <li className="flex justify-between">
                <span className="font-medium">Lunch</span>
                <span className="text-[var(--bs-muted)]">Mon–Fri · 11:30–15:00</span>
              </li>
              <li className="flex justify-between">
                <span className="font-medium">Dinner</span>
                <span className="text-[var(--bs-muted)]">Mon–Sat · 17:30–21:30</span>
              </li>
              <li className="flex justify-between">
                <span className="font-medium">Sunday table</span>
                <span className="text-[var(--bs-muted)]">Sun · 12:00–18:00</span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function StudioDelivery() {
  return (
    <div className="grid gap-6">
      <section className="bs-card flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
        <div>
          <p className="bs-kicker">Delivery & collection</p>
          <h2 className="bs-display mt-1 text-3xl">Make it easy to get your food.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
            Coverage, charges, thresholds, slots and collection points stay configurable. Fees and
            capacity are calculated once by the Storefront Commerce contract.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill tone="good">1 active zone</StatusPill>
          <StatusPill tone="neutral">3 areas</StatusPill>
          <StatusPill tone="neutral">4 slots</StatusPill>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="bs-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="bs-kicker">Zone</p>
              <h2 className="bs-display mt-1 text-2xl">Abakaliki central</h2>
            </div>
            <StatusPill tone="good">Active</StatusPill>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Delivery fee", "₦500"],
              ["Minimum order", "₦3,000"],
              ["Free from", "₦15,000"],
              ["Lead time", "35 min"],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-[var(--bs-line)] bg-[#fbf7f0] p-3"
              >
                <p className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[var(--bs-muted)]">
                  {label}
                </p>
                <p className="mt-1 text-lg font-semibold">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-5">
            <p className="bs-label">Coverage</p>
            <div className="flex flex-wrap gap-2">
              {["Abakaliki", "Kpirikpiri", "Nkaliki"].map((area) => (
                <span
                  key={area}
                  className="rounded-full border border-[var(--bs-line)] bg-white px-3 py-1.5 text-xs"
                >
                  {area}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[0.68rem] text-[var(--bs-muted)]">
              Illustrative sample coverage — real coverage comes from an approved geography dataset.
            </p>
          </div>
          <div className="mt-5">
            <p className="bs-label">Delivery slots</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                ["Mon – Fri", "17:30 – 19:00", "4 orders"],
                ["Mon – Fri", "19:00 – 20:30", "4 orders"],
                ["Saturday", "12:00 – 15:00", "6 orders"],
                ["Sunday", "12:00 – 16:00", "6 orders"],
              ].map(([day, time, capacity]) => (
                <div
                  key={`${day}-${time}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--bs-line)] bg-white px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold">{day}</p>
                    <p className="text-[var(--bs-muted)]">{time}</p>
                  </div>
                  <span className="text-[var(--bs-muted)]">{capacity}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="grid gap-6">
          <section className="bs-card overflow-hidden">
            <div className="border-b border-[var(--bs-line)] p-4">
              <p className="bs-kicker">Illustrative coverage</p>
              <h2 className="bs-display mt-1 text-2xl">A clear visual check.</h2>
              <p className="mt-1 text-xs text-[var(--bs-muted)]">
                Map-based coverage can sit alongside conventional forms. Maps are optional.
              </p>
            </div>
            <div className="relative h-64 bg-[#ece5d9] p-4">
              <svg
                viewBox="0 0 400 220"
                className="h-full w-full"
                role="img"
                aria-label="Illustrative delivery coverage"
              >
                <defs>
                  <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
                    <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#d9cfbf" strokeWidth="1" />
                  </pattern>
                  <radialGradient id="coverage" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#b95b35" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#b95b35" stopOpacity="0.04" />
                  </radialGradient>
                </defs>
                <rect width="400" height="220" fill="url(#grid)" />
                <path
                  d="M 30 160 C 90 90, 160 120, 200 65 S 310 40, 370 100"
                  stroke="#cfc2b0"
                  strokeWidth="10"
                  fill="none"
                  strokeLinecap="round"
                />
                <path
                  d="M 20 75 C 110 115, 190 155, 280 145 S 350 170, 390 150"
                  stroke="#d8ccbc"
                  strokeWidth="6"
                  fill="none"
                  strokeLinecap="round"
                />
                <circle
                  cx="205"
                  cy="105"
                  r="88"
                  fill="url(#coverage)"
                  stroke="#b95b35"
                  strokeOpacity="0.55"
                  strokeDasharray="6 5"
                />
                <circle cx="205" cy="105" r="6" fill="#b95b35" />
                <circle cx="150" cy="70" r="4" fill="#18201d" />
                <circle cx="260" cy="130" r="4" fill="#18201d" />
                <circle cx="235" cy="60" r="4" fill="#18201d" />
                <text x="215" y="102" fontSize="11" fill="#18201d" fontWeight="600">
                  Abakaliki central
                </text>
              </svg>
              <span className="absolute bottom-3 left-3 rounded-full bg-white/85 px-2.5 py-1 text-[0.62rem] text-[var(--bs-muted)]">
                Sample visual — not authoritative geography
              </span>
            </div>
          </section>
          <section className="bs-card p-5 sm:p-6">
            <p className="bs-kicker">Collection</p>
            <h2 className="bs-display mt-1 text-2xl">Kitchen counter.</h2>
            <p className="mt-2 text-sm text-[var(--bs-muted)]">
              12 Market Lane · ready in about 20 minutes. Customers see this at checkout.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

function StudioAppearance() {
  const brand = SAMPLE_STOREFRONT.brand;
  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="grid gap-6">
        <section className="bs-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="bs-kicker">Template</p>
              <h2 className="bs-display mt-1 text-3xl">Editorial Warm.</h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--bs-muted)]">
                A reusable storefront with a calm editorial rhythm: serif headlines, generous
                whitespace and photography that leads. Structured customisation keeps every business
                looking considered.
              </p>
            </div>
            <StatusPill tone="accent">Included</StatusPill>
          </div>
          <div className="mt-4 grid gap-2 text-xs text-[var(--bs-muted)] sm:grid-cols-3">
            <span>• Structured homepage sections</span>
            <span>• Mobile-first shopping bag</span>
            <span>• Delivery and collection details</span>
            <span>• Policy and consent links</span>
            <span>• Accessible contrast and controls</span>
            <span>• No page-builder complexity</span>
          </div>
        </section>
        <section className="bs-card p-5 sm:p-6">
          <p className="bs-kicker">Your storefront identity</p>
          <h2 className="bs-display mt-1 text-2xl">Set the mood.</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <FieldDisplay label="Tagline" value={brand.tagline} />
            <div>
              <p className="bs-label">Accent colour</p>
              <div className="flex items-center gap-3 rounded-[0.7rem] border border-[#e4ddd2] bg-[#fbf7f0] p-2">
                <span
                  className="h-9 w-9 rounded-lg border border-black/10"
                  style={{ background: brand.accent }}
                />
                <span className="font-mono text-sm">{brand.accent}</span>
              </div>
            </div>
            <FieldDisplay label="Hero heading" value={brand.heroTitle} className="sm:col-span-2" />
            <FieldDisplay
              label="Hero description"
              value={brand.heroBody}
              className="sm:col-span-2"
            />
            <FieldDisplay label="Story heading" value={brand.storyTitle} />
            <FieldDisplay label="Instagram" value={brand.instagram} />
          </div>
        </section>
      </div>
      <aside className="grid h-fit gap-4 lg:sticky lg:top-6">
        <section className="bs-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--bs-line)] px-4 py-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--bs-muted)]">
              Live look
            </span>
            <Link
              href="/storefront-studio?section=preview"
              className="text-xs font-semibold text-[var(--bs-accent)]"
            >
              Open full preview →
            </Link>
          </div>
          <div
            className="sf-root p-5"
            style={{ "--sf-accent": brand.accent } as React.CSSProperties}
          >
            <p className="sf-eyebrow">{brand.name}</p>
            <h3 className="sf-display mt-2 text-4xl">{brand.heroTitle}</h3>
            <p className="mt-3 text-sm leading-relaxed text-[var(--sf-muted)]">{brand.heroBody}</p>
            <div className="mt-5 overflow-hidden rounded-2xl bg-[var(--sf-accent-soft)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={brand.heroImage} alt="" className="h-48 w-full object-cover" />
            </div>
          </div>
        </section>
      </aside>
    </div>
  );
}

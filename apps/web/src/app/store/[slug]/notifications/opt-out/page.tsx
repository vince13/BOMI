import type { Metadata } from "next";
import { NotificationOptOutForm } from "../../../../../components/storefront/public/NotificationOptOutForm";
import { loadPublicStorefrontData } from "../../../../../lib/storefront-public.server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Notification opt-out",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function InvalidState({ storefrontName }: { storefrontName: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f3ec] px-4 py-12 text-[#18201d]">
      <section className="w-full max-w-lg rounded-[1.5rem] border border-[#e4ddd2] bg-[#fffdf9] p-6 shadow-sm sm:p-8">
        <p className="text-[0.67rem] font-semibold uppercase tracking-[0.18em] text-[#6c675f]">
          {storefrontName}
        </p>
        <h1 className="sf-display mt-2 text-3xl sm:text-4xl">Order-status notifications</h1>
        <p
          data-testid="opt-out-result"
          role="status"
          className="mt-5 rounded-xl border border-[#d8cfc2] bg-[#f7f3ec] p-4 text-sm leading-relaxed"
        >
          This opt-out link is not valid.
        </p>
      </section>
    </main>
  );
}

export default async function NotificationOptOutPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { slug } = await params;
  const { token: rawToken } = await searchParams;
  const token = typeof rawToken === "string" ? rawToken.trim() : "";
  const configuredSlug = process.env.STOREFRONT_TEMPLATE_SLUG?.trim() ?? "";

  let storefrontName = "Storefront";
  try {
    const data = await loadPublicStorefrontData(slug);
    if (data?.brand.name) storefrontName = data.brand.name;
  } catch {
    // Branding is optional on the minimal opt-out page; never block a valid token flow.
  }

  if (!token || token.length > 256 || (configuredSlug && configuredSlug !== slug)) {
    return <InvalidState storefrontName={storefrontName} />;
  }

  return (
    <NotificationOptOutForm slug={slug} token={token} storefrontName={storefrontName} />
  );
}

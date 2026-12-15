import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StorefrontExperience } from "../../../components/storefront/template/StorefrontExperience";
import {
  StorefrontTemplateNotConfiguredError,
  StorefrontRequestError,
  loadPublicStorefrontData,
} from "../../../lib/storefront-public.server";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const data = await loadPublicStorefrontData(slug);
    if (!data) return { title: "Storefront" };
    return {
      title: `${data.brand.name} — ${data.brand.tagline}`,
      description: data.brand.description,
    };
  } catch {
    return { title: "Storefront" };
  }
}

type PublicProblem = "not_configured" | "not_found" | "unavailable";

export default async function StorefrontPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let data = null;
  let problem: PublicProblem | null = null;
  try {
    data = await loadPublicStorefrontData(slug);
    if (!data) problem = "not_found";
  } catch (error) {
    if (error instanceof StorefrontTemplateNotConfiguredError) {
      problem = "not_configured";
    } else if (error instanceof StorefrontRequestError && error.failureCategory === "not_found") {
      problem = "not_found";
    } else {
      problem = "unavailable";
    }
  }

  if (problem === "not_found") notFound();
  if (!data || problem) {
    const notConfigured = problem === "not_configured";
    return (
      <main className="grid min-h-screen place-items-center bg-[#f7f3ec] px-4 py-16 text-[#18201d]">
        <section className="w-full max-w-lg rounded-[1.5rem] border border-[#e4ddd2] bg-[#fffdf9] p-8 text-center shadow-sm">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-[#d5cabd] text-lg">
            ◇
          </span>
          <p className="mt-5 text-[0.67rem] font-semibold uppercase tracking-[0.18em] text-[#6c675f]">
            Storefront
          </p>
          <h1 className="sf-display mt-2 text-4xl">
            {notConfigured
              ? "This storefront is not connected yet."
              : "This storefront is temporarily unavailable."}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#6c675f]">
            {notConfigured
              ? "The reusable template is ready. A server-side storefront API key and signing secret must be configured before customer data can be loaded here."
              : "The storefront is taking longer than expected to respond. Please wait a moment and try again."}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {!notConfigured ? (
              <Link href={`/store/${encodeURIComponent(slug)}`} className="sf-btn sf-btn-primary">
                Try again
              </Link>
            ) : null}
            <Link
              href="/store/demo"
              className={`sf-btn ${notConfigured ? "sf-btn-primary" : "sf-btn-light"}`}
            >
              Open design preview
            </Link>
            <Link href="/storefront" className="sf-btn sf-btn-light">
              Storefront setup
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f7f3ec]" />}>
      <StorefrontExperience data={data} />
    </Suspense>
  );
}

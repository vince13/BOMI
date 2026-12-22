import Link from "next/link";
import { apiGet } from "../../../../../lib/api.server";
import { loadStorefrontWorkspace } from "../../../../../lib/storefront-workspace.server";
import { existingWebsiteUrl } from "../../../../../lib/storefront-onboarding-route";
import { careersSiteBaseUrl } from "../../../../../lib/recruitment-business.server";
import { RecruitmentCareersControls } from "../../../../../components/recruitment/RecruitmentCareersControls";
import { RecruitmentOpeningStatusBadge } from "../../../../../components/recruitment/RecruitmentOpeningStatusBadge";
import type { JsonRecord } from "../../../../../lib/records";

export const dynamic = "force-dynamic";

export default async function StorefrontCareersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const loaded = await loadStorefrontWorkspace(id);
  if (!loaded.ok) {
    return (
      <p className="text-sm text-[var(--bs-muted)]">
        {loaded.message}{" "}
        <Link href="/storefront" className="font-semibold text-[var(--bs-accent)]">
          Back to storefronts
        </Link>
      </p>
    );
  }
  const { storefront } = loaded.workspace;
  const identity = {
    name: storefront.name,
    slug: storefront.slug,
    publicConfig: storefront.publicConfig,
    domains: storefront.domains,
  };
  const websiteBase = existingWebsiteUrl(identity) ?? careersSiteBaseUrl(
    storefront.domains.find((domain) => domain.isPrimary)?.hostname,
  );
  const [openings, settings] = await Promise.all([
    apiGet<JsonRecord[]>(
      `/api/v1/recruitment/openings?businessId=${encodeURIComponent(storefront.businessId)}`,
    ),
    apiGet<JsonRecord>(
      `/api/v1/recruitment/settings?businessId=${encodeURIComponent(storefront.businessId)}`,
    ),
  ]);
  const rows = openings.ok ? openings.data : [];
  const publishedCount = rows.filter((row) => row.status === "published").length;

  return (
    <div className="space-y-8">
      <div>
        <p className="bs-kicker">Recruitment</p>
        <h2 className="bs-display mt-1 text-3xl sm:text-4xl">Careers on {storefront.name}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--bs-muted)]">
          Manage vacancies that appear on the connected careers website. Publishing a vacancy lists it
          publicly; enable application intake when you are ready to receive candidates.
        </p>
      </div>

      {settings.ok ? (
        <RecruitmentCareersControls
          businessId={storefront.businessId}
          careersSiteUrl={`${websiteBase.replace(/\/$/, "")}/careers`}
          publishedCount={publishedCount}
          initialSettings={{
            publicIntakeEnabled: settings.data.publicIntakeEnabled === true,
            testIntakeEnabled: settings.data.testIntakeEnabled === true,
            privacyNoticeVersion: String(settings.data.privacyNoticeVersion ?? "1.0"),
            envPublicIngressForcedOn: settings.data.envPublicIngressForcedOn === true,
            envPublicIngressForcedOff: settings.data.envPublicIngressForcedOff === true,
          }}
        />
      ) : null}

      <section className="rounded-2xl border border-[var(--bs-border)] bg-[#fffdf8] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold text-[var(--bs-ink)]">Vacancies</h3>
          <Link href="/management/recruitment/openings/new" className="bs-btn bs-btn-primary text-sm">
            Create vacancy
          </Link>
        </div>
        {!openings.ok ? (
          <p className="mt-4 text-sm text-[var(--bs-muted)]">{openings.message}</p>
        ) : rows.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--bs-muted)]">
            No vacancies yet. Create a draft, complete the listing, then publish it from the vacancy
            editor.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--bs-border)] rounded-xl border border-[var(--bs-border)] bg-white">
            {rows.map((row) => (
              <li key={String(row.id)} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-semibold text-[var(--bs-ink)]">{String(row.title ?? "Vacancy")}</p>
                  <p className="text-xs text-[var(--bs-muted)]">
                    /careers/{String(row.slug ?? "")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <RecruitmentOpeningStatusBadge status={String(row.status ?? "draft")} />
                  <Link
                    href={`/management/recruitment/openings/${String(row.id)}`}
                    className="text-sm font-semibold text-[var(--bs-accent)]"
                  >
                    Edit &amp; publish
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
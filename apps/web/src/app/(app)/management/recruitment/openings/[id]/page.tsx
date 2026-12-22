import Link from "next/link";
import { apiGet } from "../../../../../../lib/api.server";
import { Callout } from "../../../../../../components/Callout";
import { PageBreadcrumbs } from "../../../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../../../components/PageHeader";
import { RecruitmentOpeningEditor } from "../../../../../../components/recruitment/RecruitmentOpeningEditor";
import { RecruitmentOpeningStatusBadge } from "../../../../../../components/recruitment/RecruitmentOpeningStatusBadge";
import {
  careersSiteBaseUrl,
} from "../../../../../../lib/recruitment-business.server";
import type { JsonRecord } from "../../../../../../lib/records";

function actorLabel(event: JsonRecord): string {
  const name = String(event.actor_display_name ?? "").trim();
  if (name) return name;
  return "Unknown user";
}

export const dynamic = "force-dynamic";

function lines(value: unknown): string {
  return Array.isArray(value) ? value.map((item) => String(item)).join("\n") : "";
}

function eventLabel(value: string): string {
  return value.replaceAll("_", " ");
}

export default async function RecruitmentOpeningDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const openingResult = await apiGet<JsonRecord>(`/api/v1/recruitment/openings/${id}`);
  const businessId = openingResult.ok ? String(openingResult.data.business_id ?? "") : "";
  const [eventsResult, settingsResult] = await Promise.all([
    apiGet<JsonRecord[]>(`/api/v1/recruitment/openings/${id}/events`),
    businessId
      ? apiGet<JsonRecord>(`/api/v1/recruitment/settings?businessId=${encodeURIComponent(businessId)}`)
      : Promise.resolve({ ok: false as const, message: "" }),
  ]);
  const opening = openingResult.ok ? openingResult.data : undefined;
  const events = eventsResult.ok ? eventsResult.data : [];

  return (
    <div className="space-y-8">
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/recruitment", label: "Recruitment" },
          { href: "/management/recruitment/openings", label: "Vacancies" },
          { href: `/management/recruitment/openings/${id}`, label: "Vacancy" },
        ]}
      />
      <PageHeader
        eyebrow="Recruitment"
        title={String(opening?.title ?? "Vacancy")}
        description="Edit the listing, publish or pause it, and review who last changed this vacancy."
      />
      {opening ? (
        <div className="flex flex-wrap items-center gap-3">
          <RecruitmentOpeningStatusBadge status={String(opening.status ?? "draft")} />
          {opening.status === "published" && opening.slug ? (
            <a
              href={`https://dsamsovenandtable.com/careers/${String(opening.slug)}`}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-semibold text-[var(--bomi-copper)]"
            >
              View on D Sams careers site →
            </a>
          ) : null}
        </div>
      ) : null}
      {!openingResult.ok ? (
        <Callout tone="warn" title="Vacancy could not be loaded">
          {openingResult.message}
        </Callout>
      ) : null}
      {opening?.status === "published" && settingsResult.ok && !settingsResult.data.publicIntakeEnabled ? (
        <Callout tone="warn" title="Visible on the careers site — applications still closed">
          This vacancy is published on{" "}
          <a
            href={`${careersSiteBaseUrl()}/careers/${String(opening.slug ?? "")}`}
            target="_blank"
            rel="noreferrer"
            className="font-semibold underline"
          >
            the careers website
          </a>
          , but candidates cannot apply until you enable intake on{" "}
          <Link href="/management/recruitment/openings" className="font-semibold underline">
            Vacancies → Careers website
          </Link>
          .
        </Callout>
      ) : null}
      {opening ? (
        <>
          <dl className="grid gap-3 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] p-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs uppercase tracking-[0.12em] text-[var(--bomi-text-muted)]">Applications</dt>
              <dd className="mt-1 font-semibold">{String(opening.application_count ?? 0)}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[0.12em] text-[var(--bomi-text-muted)]">Published</dt>
              <dd className="mt-1 font-semibold">
                {opening.published_at ? String(opening.published_at).replace("T", " ").slice(0, 16) : "Not published"}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[0.12em] text-[var(--bomi-text-muted)]">Last updated</dt>
              <dd className="mt-1 font-semibold">
                {String(opening.updated_at ?? "").replace("T", " ").slice(0, 16) || "Unknown"}
              </dd>
            </div>
          </dl>
          <RecruitmentOpeningEditor
            businessId={String(opening.business_id ?? "")}
            openingId={id}
            publicBaseUrl="https://dsamsovenandtable.com"
            initial={{
              slug: String(opening.slug ?? ""),
              title: String(opening.title ?? ""),
              departmentLabel: String(opening.department_label ?? ""),
              employmentType: String(opening.employment_type ?? ""),
              workPattern: String(opening.work_pattern ?? ""),
              locationLabel: String(opening.location_label ?? ""),
              salaryLabel: String(opening.salary_label ?? ""),
              summary: String(opening.summary ?? ""),
              description: String(opening.description ?? ""),
              aboutRole: String(opening.about_role ?? ""),
              reportsTo: String(opening.reports_to ?? ""),
              openingsCount: String(opening.openings_count ?? 1),
              applicationDeadline: String(opening.application_deadline ?? "").slice(0, 10),
              status: String(opening.status ?? "draft"),
              responsibilities: lines(opening.responsibilities),
              requirements: lines(opening.requirements),
              experienceRequirements: lines(opening.experience_requirements),
              skills: lines(opening.skills),
              niceToHave: lines(opening.nice_to_have),
            }}
          />
          <section className="space-y-3">
            <h2 className="text-base font-semibold">Change history</h2>
            {events.length === 0 ? (
              <p className="text-sm text-[var(--bomi-text-muted)]">No recorded changes yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {events.map((event) => (
                  <li
                    key={String(event.id)}
                    className="rounded-md border border-[var(--bomi-border)] px-3 py-2"
                  >
                    <span className="font-semibold capitalize">{eventLabel(String(event.event_type ?? "updated"))}</span>
                    {" · "}
                    {String(event.created_at ?? "").replace("T", " ").slice(0, 16)}
                    {event.actor_user_account_id ? ` · changed by ${actorLabel(event)}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

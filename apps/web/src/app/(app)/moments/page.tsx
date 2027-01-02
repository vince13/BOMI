import Link from "next/link";
import { listPermissions } from "../../../lib/organisation.server";
import { loadAppHubBusinessContext } from "../../../lib/app-hub.server";
import {
  getMomentsCategories,
  getMomentsContext,
  getMomentsEvents,
  type MomentsEventCategory,
  type MomentsEventSummary,
} from "../../../lib/moments.server";
import { EventCategoriesManager } from "../../../components/app-hub/EventCategoriesManager";
import { EventCreateForm } from "../../../components/app-hub/EventCreateForm";
import { StatusPill } from "../../../components/storefront/setup/SetupPrimitives";
import { formatEventTimeRange } from "../../../lib/moments-time";

export const dynamic = "force-dynamic";

function eventTone(status: string): "neutral" | "good" | "warn" | "accent" {
  if (status === "active") return "good";
  if (status === "suspended") return "warn";
  return "neutral";
}

export default async function MomentsDashboardPage() {
  const [context, permissions] = await Promise.all([
    loadAppHubBusinessContext(),
    listPermissions(),
  ]);
  const permissionList = permissions.ok ? permissions.data : [];
  const canAtBusiness = (code: string) =>
    Boolean(
      context.businessId &&
        permissionList.some(
          (permission) =>
            permission.code === code &&
            permission.scope_type === "business" &&
            permission.scope_id === context.businessId,
        ),
    );
  const canManageEvents = canAtBusiness("moments.events.manage");
  const canModerate = canAtBusiness("moments.media.moderate");
  const canManageGallery = canAtBusiness("moments.gallery.manage");
  const canDownload = canAtBusiness("moments.media.download");
  const canReadAny = canManageEvents || canModerate || canManageGallery || canDownload;

  const momentsContext =
    context.ok && context.businessId && canReadAny
      ? await getMomentsContext(context.businessId)
      : null;
  const installationId = momentsContext?.ok ? momentsContext.data.installationId : null;
  const [categoriesResult, eventsResult] =
    installationId && context.businessId
      ? await Promise.all([
          getMomentsCategories(installationId),
          canReadAny ? getMomentsEvents(context.businessId) : Promise.resolve(null),
        ])
      : [null, null];
  const categories: MomentsEventCategory[] = categoriesResult?.ok ? categoriesResult.data : [];
  const events: MomentsEventSummary[] = eventsResult?.ok ? eventsResult.data : [];
  const pendingTotal = events.reduce((sum, event) => sum + event.stats.pendingMedia, 0);
  const approvedTotal = events.reduce((sum, event) => sum + event.stats.approvedMedia, 0);

  return (
    <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <section className="relative overflow-hidden rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-10">
          <p className="bs-kicker">BOMI Moments</p>
          <h1 className="bs-display mt-3 max-w-2xl text-5xl sm:text-6xl">
            Capture the moment. Share the memories.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--bs-muted)]">
            Create events, share guest upload QR codes, review submissions and publish approved event
            galleries. Guests never need a BOMI account.
          </p>
          {context.ok ? (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--bs-line)] bg-white/70 px-3 py-1.5 text-xs font-semibold">
                Business: {context.businessName}
              </span>
              <Link href="/apps" className="bs-btn bs-btn-light px-3 py-1.5 text-xs">
                App Hub
              </Link>
            </div>
          ) : null}
        </section>

        {!context.ok ? (
          <p
            role="alert"
            className="mt-6 rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
          >
            {context.message ?? "No business context is available."}
          </p>
        ) : null}
        {context.ok && !permissions.ok ? (
          <p
            role="alert"
            className="mt-6 rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
          >
            Permissions could not be verified: {permissions.message}
          </p>
        ) : null}
        {context.ok && !canReadAny ? (
          <p className="bs-card mt-6 p-6 text-sm text-[var(--bs-muted)]">
            Your account needs a BOMI Moments permission (events manage, media moderate, gallery
            manage or media download) at this business to use BOMI Moments.
          </p>
        ) : null}
        {context.ok && canReadAny && momentsContext && !momentsContext.ok ? (
          <p className="bs-card mt-6 p-6 text-sm text-[var(--bs-muted)]">
            {momentsContext.status === 404
              ? "BOMI Moments is not installed for this business yet. Install and activate it from the App Hub first."
              : `BOMI Moments context could not be loaded: ${momentsContext.message}`}
          </p>
        ) : null}

        {installationId ? (
          <>
            <section className="mt-8 grid gap-4 sm:grid-cols-3">
              {[
                { label: "Events", value: events.length },
                { label: "Pending review", value: pendingTotal },
                { label: "Approved photos", value: approvedTotal },
              ].map((stat) => (
                <div key={stat.label} className="bs-card p-5">
                  <p className="bs-display text-4xl">{stat.value}</p>
                  <p className="mt-1 text-xs text-[var(--bs-muted)]">{stat.label}</p>
                </div>
              ))}
            </section>

            <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
              <section>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="bs-kicker">Events</p>
                    <h2 className="bs-display mt-1 text-3xl">Event management</h2>
                  </div>
                  <Link href="/apps/channels" className="bs-btn bs-btn-light">
                    App channels
                  </Link>
                </div>
                {eventsResult && !eventsResult.ok ? (
                  <p
                    role="alert"
                    className="mt-5 rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
                  >
                    Events could not be loaded: {eventsResult.message}
                  </p>
                ) : events.length === 0 ? (
                  <p className="bs-card mt-5 p-6 text-sm text-[var(--bs-muted)]">
                    No events exist yet for this business.
                  </p>
                ) : (
                  <div className="mt-5 grid gap-4">
                    {events.map((event) => (
                      <article key={event.id} className="bs-card p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="bs-kicker">
                              {event.categoryLabel} · {event.eventDate}
                              {formatEventTimeRange(event.startTime, event.endTime)
                                ? ` · ${formatEventTimeRange(event.startTime, event.endTime)}`
                                : ""}
                            </p>
                            <h3 className="bs-display mt-1 text-2xl">{event.name}</h3>
                            <p className="mt-1 text-xs text-[var(--bs-muted)]">
                              {event.celebrantOrOrganizer} · /moments/gallery/{event.publicSlug}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <StatusPill tone={eventTone(event.status)}>{event.status}</StatusPill>
                            <StatusPill tone={event.uploadStatus === "open" ? "good" : "neutral"}>
                              uploads {event.uploadStatus}
                            </StatusPill>
                            <StatusPill
                              tone={event.galleryStatus === "published" ? "accent" : "neutral"}
                            >
                              gallery {event.galleryStatus}
                            </StatusPill>
                          </div>
                        </div>
                        <p className="mt-3 text-xs text-[var(--bs-muted)]">
                          {event.stats.pendingMedia} pending · {event.stats.approvedMedia} approved ·{" "}
                          {event.stats.rejectedMedia} rejected · {event.stats.hiddenMedia} hidden ·{" "}
                          {event.stats.removedMedia} removed
                        </p>
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Link href={`/moments/${event.id}`} className="bs-btn bs-btn-primary">
                            Open event
                          </Link>
                          {event.galleryStatus === "published" &&
                          event.galleryVisibility === "public" ? (
                            <Link
                              href={`/moments/gallery/${event.publicSlug}`}
                              target="_blank"
                              className="bs-btn bs-btn-light"
                            >
                              Open public gallery
                            </Link>
                          ) : null}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <aside className="grid h-fit gap-4">
                {canManageEvents ? (
                  <EventCategoriesManager
                    installationId={installationId}
                    categories={categories.map((category) => ({
                      id: category.id,
                      code: category.code,
                      label: category.label,
                      position: category.position,
                      status: category.status,
                    }))}
                    canManage={canManageEvents}
                  />
                ) : (
                  <p className="bs-card p-5 text-sm text-[var(--bs-muted)]">
                    You need moments.events.manage to create events or manage categories.
                  </p>
                )}
                {canManageEvents ? (
                  <EventCreateForm
                    installationId={installationId}
                    categories={categories.map((category) => ({
                      id: category.id,
                      code: category.code,
                      label: category.label,
                      status: category.status,
                    }))}
                  />
                ) : null}
              </aside>
            </div>
          </>
        ) : null}
      </div>
    </main>
  );
}

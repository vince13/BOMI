import Link from "next/link";
import { listPermissions } from "../../../../lib/organisation.server";
import {
  getMomentsCategories,
  getMomentsEvent,
  getMomentsEventMedia,
} from "../../../../lib/moments.server";
import { EventEditForm } from "../../../../components/app-hub/EventEditForm";
import { EventLifecycleActions } from "../../../../components/app-hub/EventLifecycleActions";
import { GalleryControls } from "../../../../components/app-hub/GalleryControls";
import { ModerationQueue } from "../../../../components/app-hub/ModerationQueue";
import { UploadGrantsPanel } from "../../../../components/app-hub/UploadGrantsPanel";
import { ShareGrantsPanel } from "../../../../components/app-hub/ShareGrantsPanel";
import { RetentionControls } from "../../../../components/app-hub/RetentionControls";
import { RemovalRequestsPanel } from "../../../../components/app-hub/RemovalRequestsPanel";
import { StatusPill } from "../../../../components/storefront/setup/SetupPrimitives";
import { formatEventTimeRange } from "../../../../lib/moments-time";

export const dynamic = "force-dynamic";

function statusTone(status: string): "neutral" | "good" | "warn" | "accent" {
  if (status === "active" || status === "published") return "good";
  if (status === "suspended") return "warn";
  if (status === "ready_for_publication") return "accent";
  return "neutral";
}

export default async function MomentsEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [eventResult, permissions] = await Promise.all([
    getMomentsEvent(id),
    listPermissions(),
  ]);
  if (!eventResult.ok) {
    return (
      <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <Link href="/moments" className="bs-btn bs-btn-light">
            ← Back to Moments
          </Link>
          <section className="bs-card mt-6 p-8 text-center">
            <StatusPill tone="warn">Event unavailable</StatusPill>
            <h1 className="bs-display mt-4 text-3xl">This event is not available.</h1>
            <p className="mt-3 text-sm text-[var(--bs-muted)]">{eventResult.message}</p>
          </section>
        </div>
      </main>
    );
  }
  const event = eventResult.data;
  const permissionList = permissions.ok ? permissions.data : [];
  const canAtBusiness = (code: string) =>
    permissionList.some(
      (permission) =>
        permission.code === code &&
        permission.scope_type === "business" &&
        permission.scope_id === event.businessId,
    );
  const canManageEvents = canAtBusiness("moments.events.manage");
  const canModerate = canAtBusiness("moments.media.moderate");
  const canManageGallery = canAtBusiness("moments.gallery.manage");
  const canDownload = canAtBusiness("moments.media.download");
  const canReadAny = canManageEvents || canModerate || canManageGallery || canDownload;

  const [categoriesResult, mediaResult] = await Promise.all([
    getMomentsCategories(event.installationId),
    canReadAny ? getMomentsEventMedia(event.id) : Promise.resolve(null),
  ]);
  const categories = categoriesResult.ok ? categoriesResult.data : [];
  const media = mediaResult?.ok ? mediaResult.data : [];

  return (
    <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap gap-2">
          <Link href="/moments" className="bs-btn bs-btn-light">
            ← Back to Moments
          </Link>
          {event.galleryStatus === "published" && event.galleryVisibility === "public" ? (
            <Link
              href={`/moments/gallery/${event.publicSlug}`}
              target="_blank"
              className="bs-btn bs-btn-light"
            >
              Open public gallery
            </Link>
          ) : null}
          {canDownload && event.stats.approvedMedia > 0 ? (
            <a href={`/api/moments/events/${event.id}/download`} className="bs-btn bs-btn-light">
              Download approved gallery (ZIP)
            </a>
          ) : null}
        </div>

        <section className="mt-5 rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="bs-kicker">
                {event.categoryLabel} · {event.eventDate}
                {formatEventTimeRange(event.startTime, event.endTime)
                  ? ` · ${formatEventTimeRange(event.startTime, event.endTime)}`
                  : ""}
              </p>
              <h1 className="bs-display mt-1 break-words text-4xl">{event.name}</h1>
              <p className="mt-2 text-sm text-[var(--bs-muted)]">
                {event.celebrantOrOrganizer} · public slug {event.publicSlug}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusPill tone={statusTone(event.status)}>{event.status}</StatusPill>
              <StatusPill tone={event.uploadStatus === "open" ? "good" : "neutral"}>
                uploads {event.uploadStatus}
              </StatusPill>
              <StatusPill tone={statusTone(event.galleryStatus)}>
                gallery {event.galleryStatus}
              </StatusPill>
              <StatusPill tone="neutral">{event.galleryVisibility}</StatusPill>
            </div>
          </div>
          <div className="mt-6 border-t border-[var(--bs-line)] pt-5">
            <EventLifecycleActions
              eventId={event.id}
              status={event.status}
              uploadStatus={event.uploadStatus}
              canManage={canManageEvents}
            />
          </div>
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
          <section className="grid gap-6">
            <div className="bs-card p-6">
              <p className="bs-kicker">Moderation queue</p>
              <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
                <h2 className="bs-display text-3xl">Photos for review</h2>
                <p className="text-xs text-[var(--bs-muted)]">
                  {event.stats.pendingMedia} pending · {event.stats.approvedMedia} approved
                </p>
              </div>
              <div className="mt-5">
                {mediaResult && !mediaResult.ok ? (
                  <p role="alert" className="text-sm text-[var(--bomi-danger)]">
                    Media could not be loaded: {mediaResult.message}
                  </p>
                ) : (
                  <ModerationQueue
                    media={media.map((item) => ({
                      id: item.id,
                      publicReference: item.publicReference,
                      originalFilename: item.originalFilename,
                      contentType: item.contentType,
                      byteSize: item.byteSize,
                      width: item.width,
                      height: item.height,
                      moderationStatus: item.moderationStatus,
                      processingStatus: item.processingStatus,
                      moderationReason: item.moderationReason,
                      uploadGrantLabel: item.uploadGrantLabel,
                      retentionHold: item.retentionHold,
                      retentionHoldReason: item.retentionHoldReason,
                      uploadedAt: item.uploadedAt,
                      hasThumbnail: item.hasThumbnail,
                    }))}
                    canModerate={canModerate}
                    canDownload={canDownload}
                  />
                )}
              </div>
            </div>

            <div className="bs-card p-6">
              <p className="bs-kicker">Event details</p>
              <h2 className="bs-display mt-1 text-3xl">Edit event</h2>
              <div className="mt-5">
                {canManageEvents ? (
                  <EventEditForm
                    event={{
                      id: event.id,
                      name: event.name,
                      celebrantOrOrganizer: event.celebrantOrOrganizer,
                      categoryId: event.categoryId,
                      eventDate: event.eventDate,
                      startTime: event.startTime,
                      endTime: event.endTime,
                      description: event.description,
                      publicSlug: event.publicSlug,
                      status: event.status,
                    }}
                    categories={categories.map((category) => ({
                      id: category.id,
                      code: category.code,
                      label: category.label,
                      status: category.status,
                    }))}
                  />
                ) : (
                  <p className="text-sm text-[var(--bs-muted)]">
                    You need moments.events.manage to edit event details.
                  </p>
                )}
              </div>
            </div>
          </section>

          <aside className="grid h-fit gap-4">
            <section className="bs-card p-5">
              <p className="bs-kicker">Guest uploads & QR</p>
              <h2 className="bs-display mt-1 text-2xl">Share an upload link</h2>
              <p className="mt-2 text-xs leading-relaxed text-[var(--bs-muted)]">
                Guests scan the QR code to open a mobile upload page. Links are event-specific,
                expiring and revocable; QR routes never depend on the event name or slug.
              </p>
              <div className="mt-4">
                <UploadGrantsPanel
                  eventId={event.id}
                  grants={event.uploadGrants.map((grant) => ({
                    id: grant.id,
                    label: grant.label,
                    status: grant.status,
                    expiresAt: grant.expiresAt,
                    revokedAt: grant.revokedAt,
                    createdAt: grant.createdAt,
                  }))}
                  canManage={canManageEvents}
                />
              </div>
            </section>

            <section className="bs-card p-5">
              <p className="bs-kicker">Gallery publication</p>
              <h2 className="bs-display mt-1 text-2xl">Gallery status & access</h2>
              <div className="mt-4">
                <GalleryControls
                  eventId={event.id}
                  galleryStatus={event.galleryStatus}
                  galleryVisibility={event.galleryVisibility}
                  canManageGallery={canManageGallery}
                  archived={event.status === "archived"}
                />
              </div>
            </section>

            <section className="bs-card p-5">
              <p className="bs-kicker">Restricted sharing</p>
              <h2 className="bs-display mt-1 text-2xl">Celebrant & recipient links</h2>
              <p className="mt-2 text-xs leading-relaxed text-[var(--bs-muted)]">
                Share approved photos privately with the celebrant or authorised recipients. Links are
                purpose-scoped, hashed at rest, expiring and revocable, and never grant event
                administration or upload access.
              </p>
              <div className="mt-4">
                <ShareGrantsPanel
                  eventId={event.id}
                  galleryStatus={event.galleryStatus}
                  galleryVisibility={event.galleryVisibility}
                  grants={event.shareGrants.map((grant) => ({
                    id: grant.id,
                    label: grant.label,
                    purpose: grant.purpose,
                    status: grant.status,
                    expiresAt: grant.expiresAt,
                    revokedAt: grant.revokedAt,
                    createdAt: grant.createdAt,
                  }))}
                  canManageGallery={canManageGallery}
                />
              </div>
            </section>

            <section className="bs-card p-5">
              <p className="bs-kicker">Retention</p>
              <h2 className="bs-display mt-1 text-2xl">Retention holds</h2>
              <div className="mt-4">
                <RetentionControls
                  eventId={event.id}
                  retentionHold={event.retentionHold}
                  retentionHoldReason={event.retentionHoldReason}
                  canManageEvents={canManageEvents}
                />
              </div>
            </section>
          </aside>
        </div>

        <section className="bs-card mt-6 p-6">
          <p className="bs-kicker">Privacy & removal</p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
            <h2 className="bs-display text-3xl">Removal requests</h2>
            <p className="text-xs text-[var(--bs-muted)]">
              {event.removalRequests.filter((request) => request.status === "open" || request.status === "in_review").length}{" "}
              open · consent records are retained in the audit trail
            </p>
          </div>
          <p className="mt-2 max-w-3xl text-xs leading-relaxed text-[var(--bs-muted)]">
            Resolving a request with remove, hide or reject updates the linked photo immediately so it
            disappears from public, restricted-share and download routes. Removal is terminal.
          </p>
          <div className="mt-5">
            <RemovalRequestsPanel
              requests={event.removalRequests.map((request) => ({
                id: request.id,
                publicReference: request.publicReference,
                mediaReference: request.mediaReference,
                reason: request.reason,
                details: request.details,
                requesterName: request.requesterName,
                requesterContact: request.requesterContact,
                status: request.status,
                resolutionAction: request.resolutionAction,
                resolutionNote: request.resolutionNote,
                createdAt: request.createdAt,
                resolvedAt: request.resolvedAt,
              }))}
              canModerate={canModerate}
            />
          </div>
        </section>
      </div>
    </main>
  );
}

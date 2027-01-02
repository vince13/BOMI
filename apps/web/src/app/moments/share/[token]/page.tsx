import type { Metadata } from "next";
import Link from "next/link";
import { requestMomentsPublicJson } from "../../../../lib/moments-public.server";
import type { MomentsPublicShareGallery } from "../../../../../../../packages/contracts/src/moments";
import { formatEventTimeRange } from "../../../../lib/moments-time";

export const dynamic = "force-dynamic";

function formatDate(value: string): string {
  try {
    return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-NG", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return value;
  }
}

export const metadata: Metadata = {
  title: "Private event gallery — BOMI Moments",
  robots: { index: false, follow: false },
};

export default async function MomentsShareGalleryPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const result = await requestMomentsPublicJson<MomentsPublicShareGallery>(
    `/api/v1/moments/public/shares/${encodeURIComponent(token)}`,
  );

  if (!result.ok) {
    return (
      <main className="bs-shell grid min-h-screen place-items-center bg-[#f7f3ec] px-4 py-16">
        <section className="w-full max-w-lg rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-8 text-center">
          <p className="bs-kicker">BOMI Moments</p>
          <h1 className="bs-display mt-2 text-3xl">This share link is not available</h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--bs-muted)]">
            The link may have expired, been revoked, or the gallery may no longer be shared privately.
            Please ask the event organiser for a new link.
          </p>
          <Link href="/moments/remove" className="bs-btn bs-btn-light mt-5 inline-flex">
            Privacy & removal requests
          </Link>
        </section>
      </main>
    );
  }

  const { event, media, canDownload, eventSlug } = result.data;
  const base = `/api/public/moments/shares/${encodeURIComponent(token)}`;
  return (
    <main className="bs-shell min-h-screen bg-[#f7f3ec] px-4 py-8 text-[var(--bomi-ink)]">
      <div className="mx-auto max-w-5xl">
        <header className="rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-9">
          <p className="bs-kicker">
            Private share · {event.categoryLabel} · {formatDate(event.eventDate)}
            {formatEventTimeRange(event.startTime, event.endTime)
              ? ` · ${formatEventTimeRange(event.startTime, event.endTime)}`
              : ""}
          </p>
          <h1 className="bs-display mt-2 text-4xl sm:text-5xl">{event.name}</h1>
          <p className="mt-2 text-sm text-[var(--bs-muted)]">
            Shared by {event.celebrantOrOrganizer}
          </p>
          {event.description ? (
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
              {event.description}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="inline-flex rounded-full border border-[var(--bs-line)] bg-white/70 px-3 py-1 text-xs font-semibold">
              {media.length} approved {media.length === 1 ? "photo" : "photos"}
            </span>
            {canDownload && media.length > 0 ? (
              <a
                href={`${base}/download`}
                className="bs-btn bs-btn-primary px-4 py-1.5 text-xs"
              >
                Download approved gallery (ZIP)
              </a>
            ) : (
              <span className="text-xs text-[var(--bs-muted)]">
                This link is view-only; downloads are disabled.
              </span>
            )}
          </div>
          <p className="mt-4 rounded-xl border border-[#e7c99a] bg-[#fff7ea] px-3 py-2 text-xs text-[#7a4a12]">
            This is a private share link. Please do not forward it. The organiser can revoke it at any
            time; revocation immediately stops access through this link.
          </p>
        </header>

        {media.length === 0 ? (
          <section className="mt-8 rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-10 text-center">
            <h2 className="bs-display text-3xl">No approved photos yet</h2>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--bs-muted)]">
              Photos appear here only after the organiser approves them.
            </p>
          </section>
        ) : (
          <section className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {media.map((item) => (
              <figure
                key={item.reference}
                className="overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-white/80"
              >
                <a
                  href={`${base}/media/${encodeURIComponent(item.reference)}?derivative=original`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`${base}/media/${encodeURIComponent(item.reference)}?derivative=thumbnail`}
                    alt={`Approved event photo ${item.reference}`}
                    className="aspect-square w-full object-cover"
                    loading="lazy"
                  />
                </a>
                <figcaption className="flex items-center justify-between gap-2 px-3 py-2 text-[0.65rem] text-[var(--bs-muted)]">
                  <span className="font-mono">{item.reference}</span>
                  {canDownload ? (
                    <a
                      href={`${base}/media/${encodeURIComponent(item.reference)}/download`}
                      className="font-semibold text-ember underline-offset-2 hover:underline"
                    >
                      Download
                    </a>
                  ) : (
                    <span>
                      {item.width && item.height ? `${item.width}×${item.height}` : ""}
                    </span>
                  )}
                </figcaption>
              </figure>
            ))}
          </section>
        )}
        <footer className="mt-8 text-center text-xs text-[var(--bs-muted)]">
          <Link
            href={`/moments/remove?event=${encodeURIComponent(eventSlug)}`}
            className="underline underline-offset-2"
          >
            Privacy & removal requests
          </Link>{" "}
          · Powered by BOMI Moments
        </footer>
      </div>
    </main>
  );
}

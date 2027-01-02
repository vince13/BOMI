import type { Metadata } from "next";
import Link from "next/link";
import { requestBackendPublic } from "../../../../lib/api.server";
import type { MomentsPublicGallery } from "../../../../../../../packages/contracts/src/moments";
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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const result = await requestBackendPublic<MomentsPublicGallery>(
    `/api/v1/moments/public/galleries/${encodeURIComponent(slug)}`,
  );
  if (!result.ok) {
    return { title: "Event gallery — BOMI Moments", robots: { index: false, follow: false } };
  }
  return {
    title: `${result.data.event.name} — BOMI Moments`,
    description: result.data.event.description ?? `${result.data.event.categoryLabel} gallery`,
    robots: { index: false, follow: false },
  };
}

export default async function MomentsPublicGalleryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const result = await requestBackendPublic<MomentsPublicGallery>(
    `/api/v1/moments/public/galleries/${encodeURIComponent(slug)}`,
  );

  if (!result.ok) {
    return (
      <main className="bs-shell grid min-h-screen place-items-center bg-[#f7f3ec] px-4 py-16">
        <section className="w-full max-w-lg rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-8 text-center">
          <p className="bs-kicker">BOMI Moments</p>
          <h1 className="bs-display mt-2 text-3xl">This gallery is not available</h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--bs-muted)]">
            The gallery may be private, unpublished, or removed. Please contact the event organiser if
            you expected to see it here.
          </p>
        </section>
      </main>
    );
  }

  const { event, media } = result.data;
  return (
    <main className="bs-shell min-h-screen bg-[#f7f3ec] px-4 py-8 text-[var(--bomi-ink)]">
      <div className="mx-auto max-w-5xl">
        <header className="rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-9">
          <p className="bs-kicker">
            {event.categoryLabel} · {formatDate(event.eventDate)}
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
            {media.length > 0 ? (
              <a
                href={`/api/public/moments/galleries/${encodeURIComponent(slug)}/download`}
                className="bs-btn bs-btn-primary px-4 py-1.5 text-xs"
              >
                Download approved gallery (ZIP)
              </a>
            ) : null}
          </div>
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
                  href={`/api/public/moments/galleries/${encodeURIComponent(slug)}/media/${encodeURIComponent(item.reference)}?derivative=original`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/public/moments/galleries/${encodeURIComponent(slug)}/media/${encodeURIComponent(item.reference)}?derivative=thumbnail`}
                    alt={`Approved event photo ${item.reference}`}
                    className="aspect-square w-full object-cover"
                    loading="lazy"
                  />
                </a>
                <figcaption className="flex items-center justify-between gap-2 px-3 py-2 text-[0.65rem] text-[var(--bs-muted)]">
                  <span className="font-mono">{item.reference}</span>
                  <a
                    href={`/api/public/moments/galleries/${encodeURIComponent(slug)}/media/${encodeURIComponent(item.reference)}/download`}
                    className="font-semibold text-ember underline-offset-2 hover:underline"
                  >
                    Download
                  </a>
                </figcaption>
              </figure>
            ))}
          </section>
        )}
        <footer className="mt-8 text-center text-xs text-[var(--bs-muted)]">
          <Link
            href={`/moments/remove?event=${encodeURIComponent(slug)}`}
            className="underline underline-offset-2"
          >
            Privacy & removal requests
          </Link>{" "}
          ·{" "}
          <Link href="/" className="underline-offset-2 hover:underline">
            BOMI
          </Link>{" "}
          · Powered by BOMI Moments
        </footer>
      </div>
    </main>
  );
}

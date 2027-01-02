import type { Metadata } from "next";
import Link from "next/link";
import { RemovalRequestForm } from "../../../components/moments/RemovalRequestForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy and photo removal requests — BOMI Moments",
  robots: { index: false, follow: false },
};

export default async function MomentsRemovalRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string; ref?: string }>;
}) {
  const query = await searchParams;
  const defaultEventSlug =
    typeof query.event === "string" && /^[a-z0-9][a-z0-9-]{1,80}$/.test(query.event)
      ? query.event
      : "";
  const defaultReference =
    typeof query.ref === "string" && /^MOM-[A-F0-9]{10}$/.test(query.ref) ? query.ref : "";
  return (
    <main className="bs-shell min-h-screen bg-[#f7f3ec] px-4 py-8 text-[var(--bomi-ink)]">
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-8">
          <p className="bs-kicker">BOMI Moments privacy notice · 2027-01-02.v1</p>
          <h1 className="bs-display mt-2 text-4xl">Photos, consent and removal requests</h1>
          <div className="mt-5 grid gap-3 text-sm leading-relaxed text-[var(--bs-muted)]">
            <p>
              Photos submitted through a BOMI Moments guest upload link are shared with the organiser
              of that event and stored privately by BOMI on the organiser&apos;s behalf. The event
              organiser manages the event, decides whether uploads are open, reviews every photo before
              it can appear anywhere, and controls whether a gallery is private, restricted via a
              private share link, or public.
            </p>
            <p>
              Approved photos may be visible in a public gallery, in a restricted gallery shared with
              the celebrant or authorised recipients, or downloaded by authorised recipients when the
              organiser allows downloads. Photos are not public merely because someone knows an event
              slug or photo reference; public, restricted and private access are enforced separately.
            </p>
            <p>
              Uploading a photo does not give the uploader control over the privacy rights of other
              people who appear in it. Please share photos only with appropriate consent. If you appear
              in a photo, or submitted one and want it removed, use the request form. The organiser can
              remove, hide or reject the photo, and removal takes effect immediately even though
              restricted or public links may continue to exist.
            </p>
            <p>
              Retention: each BOMI Moments installation is configured with a retention period (default
              90 days for new uploads, configurable by the organiser within the platform limits).
              Media may be removed sooner if the organiser removes it or a retention hold is not in
              place. An authorised retention process deletes originals and thumbnails from private
              storage after retention or removal; consent records and audit metadata may be retained
              as evidence.
            </p>
            <p>
              Submitting this form creates a review request; it does not automatically delete a photo.
              The organiser can record a decision in BOMI Moments, and a removal decision makes the
              photo unavailable in galleries and downloads immediately. This notice explains the BOMI
              Moments workflow and is not a substitute for legal advice or a completed jurisdiction
              specific compliance review.
            </p>
          </div>
          <Link href="/" className="bs-btn bs-btn-light mt-5 inline-flex">
            Back to BOMI
          </Link>
        </section>
        <section className="rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-8">
          <p className="bs-kicker">Privacy / removal request</p>
          <h2 className="bs-display mt-2 text-3xl">Report a photo or request removal</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
            Provide the event slug and (if known) the photo reference shown on the gallery. You will
            receive a request reference for follow-up.
          </p>
          <div className="mt-5">
            <RemovalRequestForm
              defaultEventSlug={defaultEventSlug}
              defaultReference={defaultReference}
            />
          </div>
        </section>
      </div>
    </main>
  );
}

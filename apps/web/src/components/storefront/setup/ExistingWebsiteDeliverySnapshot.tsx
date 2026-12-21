import Link from "next/link";
import { StatusPill } from "./SetupPrimitives";
import {
  formatNaira,
  type DiscoveredWebsiteCommerce,
} from "../../../lib/storefront-website-commerce";
import {
  hoursAreConfirmed,
  readWebsitePolicies,
  savedOpeningHours,
  WEBSITE_POLICY_KEYS,
  WEBSITE_POLICY_LABELS,
} from "../../../lib/storefront-site-content";
import type {
  WorkspaceCollectionPoint,
  WorkspaceDeliveryZone,
} from "../../../lib/storefront-workspace.server";

export function ExistingWebsiteDeliverySnapshot({
  commerce,
  publicConfig,
  zones,
  collectionPoints,
  storefrontId,
}: {
  commerce: DiscoveredWebsiteCommerce;
  publicConfig: Record<string, unknown>;
  zones: readonly WorkspaceDeliveryZone[];
  collectionPoints: readonly WorkspaceCollectionPoint[];
  storefrontId: string;
}) {
  const savedHours = savedOpeningHours(publicConfig);
  const policies = readWebsitePolicies(publicConfig);
  const activeZones = zones.filter((zone) => zone.status === "active");
  const activePoints = collectionPoints.filter((point) => point.status === "active");

  return (
    <section className="bs-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="bs-kicker">Existing website commerce</p>
          <h2 className="bs-display mt-1 text-2xl">Delivery, collection, hours and policies.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
            The left-hand values are a snapshot of what the customer website currently shows. They
            are not the editor. Change hours, zones, slots, collection points and published policies
            with the forms below.
          </p>
        </div>
        <StatusPill tone={commerce.publicationState === "published" ? "accent" : "warn"}>
          Website {commerce.publicationState}
        </StatusPill>
      </div>

      <div className="mt-5 grid gap-3 lg:grid-cols-2">
        <article className="rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4">
          <p className="text-sm font-semibold">What the website currently shows</p>
          <p className="mt-2 text-sm text-[var(--bs-muted)]">
            Hours: {commerce.hoursNote || "Not stated on the website."}
          </p>
          <ul className="mt-2 grid gap-1 text-sm text-[var(--bs-muted)]">
            {commerce.fulfilment.map((option) => (
              <li key={option.id}>
                {option.name}: {formatNaira(option.chargeMinor)} · {option.estimatedTime || option.description}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-[var(--bs-muted)]">
            Those fulfilment lines are the original website sample copy. They do not update when you
            add BOMI zones or collection points.
          </p>
        </article>

        <article className="rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4">
          <p className="text-sm font-semibold">What is saved in BOMI</p>
          <p className="mt-2 text-sm text-[var(--bs-muted)]">
            Hours:{" "}
            {hoursAreConfirmed(savedHours) ? savedHours : "No confirmed hours saved yet."}
          </p>
          <p className="mt-2 text-sm text-[var(--bs-muted)]">
            Delivery zones:{" "}
            {activeZones.length > 0
              ? activeZones.map((zone) => zone.name).join(", ")
              : "None saved yet."}
          </p>
          <p className="mt-2 text-sm text-[var(--bs-muted)]">
            Collection points:{" "}
            {activePoints.length > 0
              ? activePoints.map((point) => point.name).join(", ")
              : "None saved yet."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href="#opening-hours" className="bs-btn bs-btn-light text-xs">
              Edit hours
            </a>
            <a href="#delivery-zones" className="bs-btn bs-btn-light text-xs">
              Edit zones
            </a>
            <a href="#collection-points" className="bs-btn bs-btn-light text-xs">
              Edit collection
            </a>
            <a href="#website-policies" className="bs-btn bs-btn-light text-xs">
              Publish policies
            </a>
          </div>
        </article>
      </div>

      <article className="mt-3 rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4">
        <p className="text-sm font-semibold">Current website policies</p>
        <ul className="mt-2 grid gap-2 text-sm text-[var(--bs-muted)]">
          {commerce.policies.map((policy) => {
            const key = policy.type;
            const saved = policies[key];
            const published = saved?.status === "published";
            return (
              <li key={policy.url} className="break-words">
                {policy.title.replace(/&amp;/g, "&")} · website {policy.draft ? "draft" : "published"}
                {published
                  ? " · BOMI published wording ready"
                  : saved?.status === "review"
                    ? " · BOMI review draft saved"
                    : " · BOMI wording not published"} ·{" "}
                <span className="break-all">{policy.url}</span>
              </li>
            );
          })}
          {commerce.policies.length === 0
            ? WEBSITE_POLICY_KEYS.map((key) => (
                <li key={key}>
                  {WEBSITE_POLICY_LABELS[key].title} ·{" "}
                  {policies[key]?.status === "published"
                    ? "BOMI published"
                    : policies[key]?.status === "review"
                      ? "BOMI owner review"
                      : "still draft"}
                </li>
              ))
            : null}
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-[var(--bs-muted)]">
          Review drafts can be saved without publishing. Live pages stay draft until the owner
          approves and publishes each policy. Checkout consent versions remain on the{" "}
          <Link href={`/storefront/${storefrontId}`} className="underline underline-offset-2">
            storefront overview
          </Link>
          .
        </p>
      </article>
    </section>
  );
}

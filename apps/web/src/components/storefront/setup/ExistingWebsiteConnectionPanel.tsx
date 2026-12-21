import Link from "next/link";
import { StatusPill } from "./SetupPrimitives";
import {
  DISCOVERY_CLASS_LABEL,
  samePhone,
  sameText,
  textConfig,
} from "../../../lib/storefront-onboarding-route";
import { sanitizeDiscoveredHours } from "../../../lib/storefront-website-commerce";
import type { WebsiteDiscovery } from "../../../lib/storefront-website-discovery.server";

export function ExistingWebsiteConnectionPanel({
  storefrontName,
  websiteUrl,
  publicationState,
  credentialsActive,
  publicConfig,
  discovery,
  productCount,
  publishedCount,
}: {
  storefrontName: string;
  websiteUrl: string;
  publicationState: string;
  credentialsActive: boolean;
  publicConfig: Record<string, unknown>;
  discovery: WebsiteDiscovery | null;
  productCount: number;
  publishedCount: number;
}) {
  const hostname = websiteUrl.replace(/^https:\/\//, "");
  const storedEmail = textConfig(publicConfig, "contactEmail");
  const storedPhone = textConfig(publicConfig, "contactPhone");
  const storedAddress = textConfig(publicConfig, "address");
  const connectionState = discovery?.connection?.state ?? (credentialsActive ? "credential_active" : "not_configured");
  const connectionLabel = discovery?.connection?.configured
    ? discovery.connection.connected
      ? "Connected"
      : "Website configured · catalogue unpublished"
    : credentialsActive
      ? "Credential active"
      : "Credential needed";

  return (
    <section className="bs-card-raised overflow-hidden p-5 sm:p-6">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-full">
          <p className="bs-kicker">Existing website connected</p>
          <h2 className="bs-display mt-1 break-words text-3xl">{storefrontName}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
            This business already has a customer website. BOMI is connecting commerce to that
            website. The current pages, branding and routes stay in place.
          </p>
        </div>
        <StatusPill tone="accent">{hostname}</StatusPill>
      </div>
      <div className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryStat label="Customer website" value={hostname} />
        <SummaryStat label="Integration" value={connectionLabel} />
        <SummaryStat
          label="Commerce catalogue"
          value={publishedCount > 0 ? `${publishedCount} published` : "Not approved yet"}
        />
        <SummaryStat
          label="Publication"
          value={publicationState === "published" ? "Published" : "Unpublished"}
        />
      </div>
      <p className="mt-4 text-sm leading-relaxed text-[var(--bs-muted)]">
        {productCount === 0
          ? "The website can stay live while the BOMI catalogue remains empty. That is a commerce onboarding gap, not a missing website."
          : "Review product mapping, prices and photographs before publishing the BOMI catalogue."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="bs-btn bs-btn-primary">
          Open existing website
        </a>
        <Link href="#commerce-catalogue" className="bs-btn bs-btn-light">
          Review commerce gaps
        </Link>
      </div>
      <div className="mt-6 min-w-0">
        <p className="bs-kicker">What BOMI found</p>
        <h3 className="bs-display mt-1 text-2xl">Reuse first, confirm only where needed.</h3>
        <div className="mt-4 grid min-w-0 gap-3">
          {(discovery?.fields ?? []).map((field) => {
            const displayValue =
              field.key === "hours" ? sanitizeDiscoveredHours(field.value) : field.value;
            return (
              <article
                key={field.key}
                className="min-w-0 overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9] p-4"
              >
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 break-words text-sm font-semibold">{field.label}</p>
                  <StatusPill tone={toneFor(field.classification)}>
                    {DISCOVERY_CLASS_LABEL[field.classification]}
                  </StatusPill>
                </div>
                <p className="mt-2 break-words text-sm text-[var(--bs-muted)] [overflow-wrap:anywhere]">
                  {displayValue || "Not found on the current website."}
                </p>
              </article>
            );
          })}
          <ComparisonRow
            label="Saved contact email"
            stored={storedEmail}
            discovered={discovery?.contactEmail ?? ""}
            match={Boolean(storedEmail && discovery?.contactEmail && sameText(storedEmail, discovery.contactEmail))}
          />
          <ComparisonRow
            label="Saved contact phone"
            stored={storedPhone}
            discovered={discovery?.contactPhone ?? ""}
            match={Boolean(storedPhone && discovery?.contactPhone && samePhone(storedPhone, discovery.contactPhone))}
          />
          <ComparisonRow
            label="Saved address"
            stored={storedAddress}
            discovered={discovery?.address ?? ""}
            match={Boolean(storedAddress && discovery?.address && sameText(storedAddress, discovery.address))}
          />
          <article className="min-w-0 overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9] p-4">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 break-words text-sm font-semibold">BOMI credential and catalogue authority</p>
              <StatusPill tone="warn">{DISCOVERY_CLASS_LABEL.business_approval}</StatusPill>
            </div>
            <p className="mt-2 break-words text-sm text-[var(--bs-muted)]">
              Connection status: {connectionState}. Products, prices, stock, delivery and policies
              become BOMI records only after business approval. Existing website copy is proposed
              information, not an approved commerce catalogue.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-white/80 p-4">
      <p className="text-xs text-[var(--bs-muted)]">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold [overflow-wrap:anywhere]">{value}</p>
    </div>
  );
}

function ComparisonRow({
  label,
  stored,
  discovered,
  match,
}: {
  label: string;
  stored: string;
  discovered: string;
  match: boolean;
}) {
  const classification = !discovered && !stored
    ? "needs_business_input"
    : match || (stored && !discovered)
      ? "already_available"
      : stored && discovered
        ? "needs_confirmation"
        : "needs_confirmation";
  return (
    <article className="min-w-0 overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 break-words text-sm font-semibold">{label}</p>
        <StatusPill tone={toneFor(classification)}>{DISCOVERY_CLASS_LABEL[classification]}</StatusPill>
      </div>
      <p className="mt-2 break-words text-sm text-[var(--bs-muted)] [overflow-wrap:anywhere]">
        BOMI: {stored || "Not stored yet."}
        {discovered ? ` · Website: ${discovered}` : ""}
      </p>
    </article>
  );
}

function toneFor(classification: keyof typeof DISCOVERY_CLASS_LABEL) {
  if (classification === "already_available") return "good" as const;
  if (classification === "business_approval" || classification === "needs_confirmation") return "warn" as const;
  if (classification === "bomi_integration") return "accent" as const;
  return "neutral" as const;
}

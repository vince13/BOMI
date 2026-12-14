import Link from "next/link";
import { loadStorefrontWorkspace } from "../../../../../lib/storefront-workspace.server";
import { DeliveryManager } from "../../../../../components/storefront/setup/DeliveryManager";
import { StatusPill } from "../../../../../components/storefront/setup/SetupPrimitives";

export const dynamic = "force-dynamic";

export default async function StorefrontDeliveryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await loadStorefrontWorkspace(id);
  if (!result.ok) {
    return (
      <section className="bs-card p-8 text-center">
        <h2 className="bs-display text-3xl">Delivery setup unavailable.</h2>
        <p className="mt-3 text-sm text-[var(--bs-muted)]">{result.message}</p>
        <Link href="/storefront" className="bs-btn bs-btn-primary mt-5">
          Back to storefronts
        </Link>
      </section>
    );
  }
  const { storefront, zones, geography } = result.workspace;
  const activeZones = zones.filter((zone) => zone.status === "active");
  const areaCount = activeZones.reduce((total, zone) => total + zone.areas.length, 0);
  const slotCount = activeZones.reduce((total, zone) => total + zone.slots.length, 0);
  return (
    <div className="grid gap-6">
      <section className="bs-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="bs-kicker">Delivery & collection</p>
            <h2 className="bs-display mt-1 text-3xl">Make it easy to get your food.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
              Configure coverage, charges, minimum orders, free-delivery thresholds, service
              windows, capacity and collection points. Fees and capacity are calculated by the
              existing Storefront Commerce contract — not duplicated here.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusPill tone={activeZones.length > 0 ? "good" : "warn"}>
              {activeZones.length} zone{activeZones.length === 1 ? "" : "s"}
            </StatusPill>
            <StatusPill tone="neutral">
              {areaCount} area{areaCount === 1 ? "" : "s"}
            </StatusPill>
            <StatusPill tone="neutral">
              {slotCount} slot{slotCount === 1 ? "" : "s"}
            </StatusPill>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-xs text-[var(--bs-muted)]">
          <span>
            Geography source:{" "}
            {geography.states.length > 0
              ? `${geography.states.length} state(s), ${geography.lgas.length} LGA(s), ${geography.localities.length} locality(ies) loaded`
              : "authoritative dataset pending — no coverage is fabricated"}
          </span>
        </div>
      </section>
      <DeliveryManager storefrontId={storefront.id} zones={zones} geography={geography} />
    </div>
  );
}

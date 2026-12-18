import type { ApiResult } from "../lib/api.server";
import type { JsonRecord } from "../lib/records";
import { Callout } from "./Callout";

function metric(label: string, value: string | undefined) {
  return (
    <div className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-[var(--bomi-muted)]">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-[var(--bomi-ink)]">{value ?? "–"}</p>
    </div>
  );
}

export function OperationalMetricGrid({ result }: { result: ApiResult<JsonRecord> }) {
  if (!result.ok) {
    return (
      <Callout tone="warn" title="Summary unavailable">
        {result.message}
      </Callout>
    );
  }
  const d = result.data;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="inventory-operational-summary">
      {metric("Stock items", String(d.stockItemCount ?? ""))}
      {metric("Locations", String(d.locationCount ?? ""))}
      {metric("Movements recorded", String(d.movementCount ?? ""))}
      {metric("Orders awaiting receipt", String(d.openPurchaseOrderCount ?? ""))}
      {metric("Count variances", String(d.countVarianceRows ?? ""))}
      {metric("Zero-stock rows", String(d.zeroOrNegativeStockRows ?? ""))}
    </div>
  );
}
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExistingWebsiteCommerceReview } from "./ExistingWebsiteCommerceReview";
import type { DiscoveredWebsiteCommerce } from "../../../lib/storefront-website-commerce";

export function ExistingWebsiteCommercePanel({
  commerce,
  imported,
}: {
  commerce: DiscoveredWebsiteCommerce;
  imported: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(!imported);
  const [refreshing, setRefreshing] = useState(false);

  async function refreshSnapshot() {
    setRefreshing(true);
    try {
      router.refresh();
    } finally {
      window.setTimeout(() => setRefreshing(false), 600);
    }
  }

  return (
    <section className="bs-card overflow-hidden p-5 sm:p-6">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-full">
          <p className="bs-kicker">Existing website commerce</p>
          <h2 className="bs-display mt-1 text-2xl">
            {imported ? "Original website snapshot" : "What the current website already has"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
            {imported
              ? "You already imported these into BOMI. Expand only when you need to compare against the live website. Importing does not publish or change the customer site."
              : "Read-only view from the live website. Import into BOMI as drafts when you are ready to edit in Products below."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="bs-btn bs-btn-light text-xs"
            disabled={refreshing}
            onClick={() => void refreshSnapshot()}
          >
            {refreshing ? "Refreshing…" : "Refresh snapshot from website"}
          </button>
          <button
            type="button"
            className="bs-btn bs-btn-light text-xs"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Collapse snapshot" : `Expand snapshot (${commerce.products.length} products)`}
          </button>
        </div>
      </div>
      {!open ? (
        <p className="mt-3 rounded-xl border border-dashed border-[#d8cfc2] bg-[#fffdf9] px-4 py-3 text-sm text-[var(--bs-muted)]">
          Snapshot collapsed to keep focus on your BOMI products. Expand to compare names, prices, and photos
          from the live website ({commerce.products.length} product{commerce.products.length === 1 ? "" : "s"}).
        </p>
      ) : null}
      {open ? (
        <div className="mt-4 border-t border-[var(--bs-line)] pt-4">
          <ExistingWebsiteCommerceReview commerce={commerce} imported={imported} bare />
        </div>
      ) : null}
    </section>
  );
}
import Link from "next/link";
import { loadFbWorkspace } from "../../../lib/fb-workspace.server";
import { FbPageIntro } from "../../../components/fb/FbPageIntro";
import { FbStatGrid } from "../../../components/fb/FbStatGrid";
import { DataTable } from "../../../components/DataTable";

export const dynamic = "force-dynamic";

export default async function FoodBeverageOverviewPage() {
  const ws = await loadFbWorkspace();

  const quickActions = [
    ws.catalogue
      ? { href: "/food-and-beverage/catalogue", label: "Manage catalogue", desc: "Products, recipes and menus" }
      : null,
    ws.service
      ? { href: "/food-and-beverage/service", label: "Record service", desc: "Orders, lines and settlement" }
      : null,
    ws.productionAllowed || ws.wasteAllowed
      ? { href: "/food-and-beverage/kitchen", label: "Kitchen operations", desc: "Production and waste" }
      : null,
  ].filter(Boolean) as { href: string; label: string; desc: string }[];

  return (
    <main>
      <FbPageIntro
        title="Operational overview"
        description="A single view of catalogue health, open service, kitchen activity, and ledger settlement. Counts reflect records you are authorised to see at your selected business scopes — not fabricated metrics."
      />
      <FbStatGrid
        items={[
          {
            label: "Products in catalogue",
            value: ws.stats.productCount,
            hint: ws.products.ok ? undefined : "Catalogue list unavailable",
          },
          {
            label: "Menus configured",
            value: ws.stats.menuCount,
            hint: ws.menus.ok ? undefined : "Menu list unavailable",
          },
          {
            label: "Open service orders",
            value: ws.stats.openOrderCount,
            hint: "Orders without a recorded settlement",
          },
          {
            label: "Settled orders",
            value: ws.stats.settledOrderCount,
            hint: "Posted through shared ledger",
          },
          {
            label: "Production batches",
            value: ws.stats.productionBatchCount,
            hint: "Linked inventory movements",
          },
          {
            label: "Waste events",
            value: ws.stats.wasteEventCount,
            hint: "Recorded adjustments",
          },
        ]}
      />
      {quickActions.length > 0 ? (
        <section className="mt-10" aria-labelledby="fb-quick-actions">
          <h2 id="fb-quick-actions" className="text-lg font-semibold">
            Where to go next
          </h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-3">
            {quickActions.map((action) => (
              <li key={action.href}>
                <Link
                  href={action.href}
                  className="block h-full rounded-xl border border-[var(--bomi-border)] bg-white/80 p-5 shadow-sm transition hover:border-[var(--bomi-copper)] hover:shadow-md"
                >
                  <span className="font-semibold text-[var(--bomi-ink)]">{action.label}</span>
                  <p className="mt-2 text-sm text-[var(--bomi-muted)]">{action.desc}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="mt-8 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm" role="status">
          No food &amp; beverage write permissions are granted at your visible scopes. Ask an
          administrator for catalogue, service, or kitchen permissions.
        </p>
      )}
      <DataTable
        title="Recent service orders"
        result={ws.orders}
        columns={[
          { key: "description", label: "Order" },
          { key: "amount", label: "Amount" },
          { key: "currency_code", label: "Currency" },
          { key: "scope_type", label: "Scope" },
          { key: "created_at", label: "Created" },
        ]}
        empty="No service orders are visible yet. Create one from Service & orders when authorised."
        testId="fb-overview-orders"
      />
      <p className="mt-6 text-xs text-[var(--bomi-text-muted)]">
        POS, pricing engines, and menu versioning controls remain deferred per programme scope.
        Settlement uses the shared finance ledger (IMPL-015).
      </p>
    </main>
  );
}
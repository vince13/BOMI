import { loadFbWorkspace } from "../../../lib/fb-workspace.server";
import { FbPageIntro } from "../../../components/fb/FbPageIntro";
import { FbStatGrid } from "../../../components/fb/FbStatGrid";
import { FbContentSection } from "../../../components/fb/FbContentSection";
import { DataTable } from "../../../components/DataTable";
import { QuickActionLink } from "../../../components/QuickActionLink";
import { Callout } from "../../../components/Callout";

export const dynamic = "force-dynamic";

export default async function FoodBeverageOverviewPage() {
  const ws = await loadFbWorkspace();

  const quickActions = [
    ws.catalogue
      ? {
          href: "/food-and-beverage/catalogue",
          label: "Catalogue",
          desc: "Products, recipes, and menus for what you sell.",
        }
      : null,
    ws.service
      ? {
          href: "/food-and-beverage/service",
          label: "Service & orders",
          desc: "Take orders, add lines, and settle to the ledger.",
        }
      : null,
    ws.productionAllowed || ws.wasteAllowed
      ? {
          href: "/food-and-beverage/kitchen",
          label: "Kitchen",
          desc: "Production batches and waste against stock.",
        }
      : null,
  ].filter(Boolean) as { href: string; label: string; desc: string }[];

  return (
    <main>
      <FbPageIntro
        title="Operational overview"
        description="See catalogue health, open orders, kitchen activity, and settlements at a glance. Figures are only what you are allowed to view — never guessed zeros."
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
        <FbContentSection title="Where to go next" description="Jump straight into daily tasks.">
          <div className="grid gap-3 sm:grid-cols-3">
            {quickActions.map((action) => (
              <QuickActionLink
                key={action.href}
                href={action.href}
                label={action.label}
                description={action.desc}
              />
            ))}
          </div>
        </FbContentSection>
      ) : (
        <div className="mt-8">
          <Callout tone="warn" title="No write access yet">
            Ask an administrator for catalogue, service, or kitchen permissions at your business
            scope.
          </Callout>
        </div>
      )}
      <FbContentSection title="Recent orders" description="Latest service orders you can see.">
        <DataTable
          title="Service orders"
          className="mt-0"
          result={ws.orders}
          columns={[
            { key: "description", label: "Order" },
            { key: "amount", label: "Amount" },
            { key: "currency_code", label: "Currency" },
            { key: "scope_type", label: "Scope" },
            { key: "created_at", label: "Created" },
          ]}
          empty="No service orders yet. Create one from Service & orders when you are authorised."
          testId="fb-overview-orders"
        />
      </FbContentSection>
      <p className="mt-8 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
        POS and advanced pricing remain out of scope for this release. Settlement uses the shared
        finance ledger.
      </p>
    </main>
  );
}
import Link from "next/link";
import { apiGet } from "../../../lib/api.server";
import { listStorefronts } from "../../../lib/storefront-workspace.server";
import { listNodesDetailed, listPermissions } from "../../../lib/organisation.server";
import { OrderStatusBadge } from "../../../components/orders/OrderStatusBadge";
import { ModuleIntelligencePanel } from "../../../components/intelligence/ModuleIntelligencePanel";
import { StatusPill } from "../../../components/storefront/setup/SetupPrimitives";
import {
  ORDER_STATUS_LABELS,
  formatOrderDate,
  type OperatorOrder,
} from "../../../lib/orders.server";
import type { CommerceOrderStatus } from "../../../../../../packages/contracts/src/storefront-commerce";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

const STATUS_OPTIONS: CommerceOrderStatus[] = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "out_for_delivery",
  "completed",
  "cancelled",
  "rejected",
];

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const raw = await searchParams;
  const q = single(raw.q).trim();
  const status = single(raw.status).trim();
  const storefrontId = single(raw.storefrontId).trim();
  const branchId = single(raw.branchId).trim();
  const fulfilmentMethod = single(raw.fulfilmentMethod).trim();
  const fromDate = single(raw.fromDate).trim();
  const toDate = single(raw.toDate).trim();

  const [permissions, storefronts, nodes] = await Promise.all([
    listPermissions(),
    listStorefronts(),
    listNodesDetailed(),
  ]);
  const permissionList = permissions.ok ? permissions.data : [];
  const canRead = permissionList.some(
    (permission) =>
      permission.code === "commerce.order.read" || permission.code === "commerce.order.manage",
  );
  const canManage = permissionList.some(
    (permission) => permission.code === "commerce.order.manage",
  );

  if (!permissions.ok || !canRead) {
    return (
      <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <p className="bs-kicker">BOMI Commerce</p>
          <h1 className="bs-display mt-2 text-5xl">Orders</h1>
          <section className="bs-card mt-8 p-8 text-center">
            <StatusPill tone="warn">Restricted access</StatusPill>
            <h2 className="bs-display mt-4 text-3xl">Order workspace is restricted.</h2>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--bs-muted)]">
              {permissions.ok
                ? "Your account needs commerce.order.read to view orders or commerce.order.manage to act on them. Ask an administrator to grant the permission at the exact business scope."
                : `Order access could not be verified: ${permissions.message}`}
            </p>
            <Link href="/" className="bs-btn bs-btn-primary mt-6">
              Back to dashboard
            </Link>
          </section>
        </div>
      </main>
    );
  }

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  if (storefrontId) params.set("storefrontId", storefrontId);
  if (branchId) params.set("branchId", branchId);
  if (fulfilmentMethod) params.set("fulfilmentMethod", fulfilmentMethod);
  if (fromDate) params.set("fromDate", fromDate);
  if (toDate) params.set("toDate", toDate);
  params.set("limit", "100");

  const result = await apiGet<OperatorOrder[]>(
    `/api/v1/commerce/orders${params.size > 0 ? `?${params.toString()}` : ""}`,
  );
  const orders = result.ok ? result.data : [];
  const storefrontList = storefronts.ok ? storefronts.data : [];
  const branchOptions = nodes.nodes.filter((node) => node.scopeType === "branch");
  const hasFilters = Boolean(
    q || status || storefrontId || branchId || fulfilmentMethod || fromDate || toDate,
  );
  const counts = {
    total: orders.length,
    new: orders.filter((order) => order.status === "pending").length,
    active: orders.filter((order) =>
      ["confirmed", "preparing", "ready", "out_for_delivery"].includes(order.status),
    ).length,
    done: orders.filter((order) => order.status === "completed").length,
  };

  return (
    <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <section className="relative overflow-hidden rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-9">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#f2e4da] blur-2xl" />
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="bs-kicker">BOMI Commerce</p>
              <h1 className="bs-display mt-3 text-5xl sm:text-6xl">Orders, calmly handled.</h1>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)] sm:text-base">
                Follow new orders, move each one through its permitted lifecycle and keep every
                action auditable. Customer tracking shows only a safe, minimal view.
              </p>
            </div>
            <Link href="/storefront" className="bs-btn bs-btn-light">
              Storefront setup
            </Link>
          </div>
          <div className="relative mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Visible orders", value: counts.total },
              { label: "New", value: counts.new },
              { label: "In progress", value: counts.active },
              { label: "Completed", value: counts.done },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-[var(--bs-line)] bg-white/75 p-4"
              >
                <p className="text-3xl font-semibold tracking-tight">{stat.value}</p>
                <p className="mt-1 text-xs text-[var(--bs-muted)]">{stat.label}</p>
              </div>
            ))}
          </div>
        </section>

        <ModuleIntelligencePanel
          moduleKey="commerce"
          nodes={nodes.nodes}
          permissions={permissionList}
        />

        <section className="bs-card mt-6 p-4 sm:p-5">
          <form method="get" className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="md:col-span-2">
              <label htmlFor="order-filter-q" className="bs-label">
                Search
              </label>
              <input
                id="order-filter-q"
                name="q"
                type="search"
                defaultValue={q}
                className="bs-input"
                placeholder="Reference, customer name, phone or email"
              />
            </div>
            <div>
              <label htmlFor="order-filter-status" className="bs-label">
                Status
              </label>
              <select
                id="order-filter-status"
                name="status"
                defaultValue={status}
                className="bs-select"
              >
                <option value="">All statuses</option>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {ORDER_STATUS_LABELS[option]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="order-filter-fulfilment" className="bs-label">
                Fulfilment
              </label>
              <select
                id="order-filter-fulfilment"
                name="fulfilmentMethod"
                defaultValue={fulfilmentMethod}
                className="bs-select"
              >
                <option value="">Delivery &amp; collection</option>
                <option value="delivery">Delivery</option>
                <option value="collection">Collection</option>
              </select>
            </div>
            <div>
              <label htmlFor="order-filter-storefront" className="bs-label">
                Storefront
              </label>
              <select
                id="order-filter-storefront"
                name="storefrontId"
                defaultValue={storefrontId}
                className="bs-select"
              >
                <option value="">All storefronts</option>
                {storefrontList.map((storefront) => (
                  <option key={storefront.id} value={storefront.id}>
                    {storefront.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="order-filter-branch" className="bs-label">
                Branch
              </label>
              <select
                id="order-filter-branch"
                name="branchId"
                defaultValue={branchId}
                className="bs-select"
              >
                <option value="">All branches</option>
                {branchOptions.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="order-filter-from" className="bs-label">
                From
              </label>
              <input
                id="order-filter-from"
                name="fromDate"
                type="date"
                defaultValue={fromDate}
                className="bs-input"
              />
            </div>
            <div>
              <label htmlFor="order-filter-to" className="bs-label">
                To
              </label>
              <input
                id="order-filter-to"
                name="toDate"
                type="date"
                defaultValue={toDate}
                className="bs-input"
              />
            </div>
            <div className="flex flex-wrap items-end gap-2 md:col-span-2 xl:col-span-4">
              <button type="submit" className="bs-btn bs-btn-primary">
                Apply filters
              </button>
              {hasFilters ? (
                <Link href="/orders" className="bs-btn bs-btn-ghost">
                  Clear filters
                </Link>
              ) : null}
              {!canManage ? (
                <span className="text-xs text-[var(--bs-muted)]">
                  Read-only access: order status actions need <code>commerce.order.manage</code>.
                </span>
              ) : null}
            </div>
          </form>
        </section>

        {!result.ok ? (
          <section className="bs-card mt-6 p-8 text-center">
            <StatusPill tone="warn">Orders unavailable</StatusPill>
            <h2 className="bs-display mt-4 text-3xl">We could not load orders.</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-[var(--bs-muted)]">
              {result.message} ({result.code}). No data has been guessed or shown as empty.
            </p>
          </section>
        ) : orders.length === 0 ? (
          <section className="bs-card mt-6 p-10 text-center">
            <StatusPill tone="neutral">{hasFilters ? "No matches" : "Quiet for now"}</StatusPill>
            <h2 className="bs-display mt-4 text-3xl">
              {hasFilters ? "No orders match these filters." : "No orders yet."}
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--bs-muted)]">
              {hasFilters
                ? "Try a wider date range, another storefront or clear the filters. Nothing has been hidden from your permissions."
                : "When a customer completes guest checkout on a published storefront, the order will appear here for authorised operators."}
            </p>
            {hasFilters ? (
              <Link href="/orders" className="bs-btn bs-btn-light mt-5">
                Clear filters
              </Link>
            ) : (
              <Link href="/storefront" className="bs-btn bs-btn-light mt-5">
                Open storefront setup
              </Link>
            )}
          </section>
        ) : (
          <section className="mt-6 grid gap-3">
            {orders.map((order) => (
              <article
                key={order.id}
                className="bs-card p-4 transition-shadow hover:shadow-[0_16px_38px_rgba(14,26,36,0.08)] sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/orders/${encodeURIComponent(order.reference)}`}
                        className="font-mono text-sm font-semibold text-[var(--bs-ink)] underline-offset-4 hover:underline"
                      >
                        {order.reference}
                      </Link>
                      <OrderStatusBadge status={order.status} />
                      <StatusPill tone="neutral">
                        {order.fulfilmentMethod === "collection" ? "Collection" : "Delivery"}
                      </StatusPill>
                    </div>
                    <p className="mt-2 text-sm font-medium">{order.contactName}</p>
                    <p className="mt-1 text-xs text-[var(--bs-muted)]">
                      {order.storefrontName}
                      {order.branchName ? ` · ${order.branchName}` : ""} ·{" "}
                      {formatOrderDate(order.placedAt)}
                    </p>
                    <p className="mt-2 line-clamp-2 text-xs text-[var(--bs-muted)]">
                      {order.lines
                        .slice(0, 3)
                        .map((line) => `${line.quantity} × ${line.productName}`)
                        .join(" · ")}
                      {order.lines.length > 3 ? ` · +${order.lines.length - 3} more` : ""}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2 text-right">
                    <p className="text-lg font-semibold">
                      {new Intl.NumberFormat("en-NG", {
                        style: "currency",
                        currency: order.currencyCode,
                        maximumFractionDigits: 0,
                      }).format(order.totalMinor / 100)}
                    </p>
                    <p className="text-xs text-[var(--bs-muted)]">
                      {order.assignedToName ? `Assigned: ${order.assignedToName}` : "Unassigned"}
                    </p>
                    <Link
                      href={`/orders/${encodeURIComponent(order.reference)}`}
                      className="bs-btn bs-btn-light px-4 py-2 text-xs"
                    >
                      Open order
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

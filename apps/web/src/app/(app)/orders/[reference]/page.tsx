import Link from "next/link";
import { apiGet } from "../../../../lib/api.server";
import { listPermissions } from "../../../../lib/organisation.server";
import { OrderStatusBadge } from "../../../../components/orders/OrderStatusBadge";
import { OrderActionPanel } from "../../../../components/orders/OrderActionPanel";
import { StatusPill } from "../../../../components/storefront/setup/SetupPrimitives";
import {
  deliveryAddressLines,
  formatOrderDate,
  optionLabel,
  orderEventLabel,
  type OperatorOrder,
  type OrderOperatorOption,
} from "../../../../lib/orders.server";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const { reference } = await params;
  const permissions = await listPermissions();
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
        <div className="mx-auto max-w-3xl">
          <Link href="/orders" className="bs-btn bs-btn-ghost px-0">
            ← All orders
          </Link>
          <section className="bs-card mt-6 p-8 text-center">
            <StatusPill tone="warn">Restricted access</StatusPill>
            <h1 className="bs-display mt-4 text-4xl">Order access is restricted.</h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--bs-muted)]">
              {permissions.ok
                ? "Your account needs commerce.order.read to view order details or commerce.order.manage to act on them."
                : permissions.message}
            </p>
          </section>
        </div>
      </main>
    );
  }

  const listing = await apiGet<OperatorOrder[]>(
    `/api/v1/commerce/orders?q=${encodeURIComponent(reference)}&limit=10`,
  );
  if (!listing.ok) {
    return (
      <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto max-w-3xl">
          <Link href="/orders" className="bs-btn bs-btn-ghost px-0">
            ← All orders
          </Link>
          <section className="bs-card mt-6 p-8 text-center">
            <StatusPill tone="warn">Order unavailable</StatusPill>
            <h1 className="bs-display mt-4 text-4xl">We could not load this order.</h1>
            <p className="mx-auto mt-3 max-w-lg text-sm text-[var(--bs-muted)]">
              {listing.message} ({listing.code})
            </p>
          </section>
        </div>
      </main>
    );
  }
  const match = listing.data.find(
    (order) => order.reference.toLowerCase() === decodeURIComponent(reference).toLowerCase(),
  );
  if (!match) {
    return (
      <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto max-w-3xl">
          <Link href="/orders" className="bs-btn bs-btn-ghost px-0">
            ← All orders
          </Link>
          <section className="bs-card mt-6 p-8 text-center">
            <StatusPill tone="neutral">Not found</StatusPill>
            <h1 className="bs-display mt-4 text-4xl">That order reference is not visible.</h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--bs-muted)]">
              Check the reference or whether this order belongs to a storefront in your authorised
              tenant scope. Another tenant’s order is never disclosed.
            </p>
            <Link href="/orders" className="bs-btn bs-btn-primary mt-5">
              Back to orders
            </Link>
          </section>
        </div>
      </main>
    );
  }

  const detailResult = await apiGet<OperatorOrder>(
    `/api/v1/commerce/orders/${encodeURIComponent(match.id)}`,
  );
  if (!detailResult.ok) {
    return (
      <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto max-w-3xl">
          <Link href="/orders" className="bs-btn bs-btn-ghost px-0">
            ← All orders
          </Link>
          <section className="bs-card mt-6 p-8 text-center">
            <StatusPill tone="warn">Order unavailable</StatusPill>
            <h1 className="bs-display mt-4 text-4xl">Order detail could not be loaded.</h1>
            <p className="mx-auto mt-3 max-w-lg text-sm text-[var(--bs-muted)]">
              {detailResult.message} ({detailResult.code})
            </p>
          </section>
        </div>
      </main>
    );
  }
  const order = detailResult.data;
  const operatorsResult = canManage
    ? await apiGet<OrderOperatorOption[]>(
        `/api/v1/commerce/order-operators?businessId=${encodeURIComponent(order.businessId)}`,
      )
    : null;
  const operators = operatorsResult?.ok ? operatorsResult.data : [];
  const addressLines = deliveryAddressLines(order.deliveryAddress);

  return (
    <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/orders"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--bs-muted)] hover:text-[var(--bs-accent)]"
        >
          <span aria-hidden>←</span> All orders
        </Link>

        <header className="mt-4 flex flex-wrap items-start justify-between gap-5 rounded-[1.5rem] border border-[var(--bs-line)] bg-[#fffdf9] p-5 sm:p-7">
          <div>
            <p className="bs-kicker">{order.storefrontName}</p>
            <h1 className="bs-display mt-2 font-mono text-3xl sm:text-4xl">{order.reference}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={order.status} />
              <StatusPill tone="neutral">
                {order.fulfilmentMethod === "collection" ? "Collection" : "Delivery"}
              </StatusPill>
              <span className="text-xs text-[var(--bs-muted)]">
                Placed {formatOrderDate(order.placedAt)}
              </span>
              {order.branchName ? (
                <span className="text-xs text-[var(--bs-muted)]">· {order.branchName}</span>
              ) : null}
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="bs-label">Order total</p>
            <p className="text-3xl font-semibold tracking-tight">
              {new Intl.NumberFormat("en-NG", {
                style: "currency",
                currency: order.currencyCode,
                maximumFractionDigits: 0,
              }).format(order.totalMinor / 100)}
            </p>
            <p className="mt-1 text-xs capitalize text-[var(--bs-muted)]">
              Payment: {order.paymentStatus.replaceAll("_", " ")}
            </p>
            <p className="text-xs text-[var(--bs-muted)]">
              {order.assignedToName ? `Assigned to ${order.assignedToName}` : "Unassigned"}
            </p>
          </div>
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="grid gap-6">
            <section className="bs-card p-5 sm:p-6">
              <p className="bs-kicker">Items</p>
              <h2 className="bs-display mt-1 text-2xl">What the customer ordered.</h2>
              <div className="mt-5 divide-y divide-[var(--bs-line)] border-y border-[var(--bs-line)]">
                {order.lines.map((line, index) => (
                  <div
                    key={`${line.productId}-${line.variantId}-${index}`}
                    className="flex flex-wrap items-start justify-between gap-4 py-4"
                  >
                    <div>
                      <p className="text-sm font-semibold">
                        {line.quantity} × {line.productName}
                      </p>
                      <p className="mt-1 text-xs text-[var(--bs-muted)]">
                        {line.variantName}
                        {optionLabel(line.optionValues)
                          ? ` · ${optionLabel(line.optionValues)}`
                          : ""}
                      </p>
                      <p className="mt-1 text-[0.68rem] uppercase tracking-[0.1em] text-[var(--bs-muted)]">
                        SKU {line.sku}
                      </p>
                    </div>
                    <div className="text-right text-sm">
                      <p className="font-semibold">
                        {new Intl.NumberFormat("en-NG", {
                          style: "currency",
                          currency: order.currencyCode,
                          maximumFractionDigits: 0,
                        }).format(line.lineTotalMinor / 100)}
                      </p>
                      <p className="mt-1 text-xs text-[var(--bs-muted)]">
                        {new Intl.NumberFormat("en-NG", {
                          style: "currency",
                          currency: order.currencyCode,
                          maximumFractionDigits: 0,
                        }).format(line.unitPriceMinor / 100)}{" "}
                        each
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <dl className="mt-5 grid gap-2 text-sm sm:max-w-xs sm:justify-self-end">
                <div className="flex justify-between gap-8">
                  <dt className="text-[var(--bs-muted)]">Subtotal</dt>
                  <dd>
                    {new Intl.NumberFormat("en-NG", {
                      style: "currency",
                      currency: order.currencyCode,
                      maximumFractionDigits: 0,
                    }).format(order.subtotalMinor / 100)}
                  </dd>
                </div>
                <div className="flex justify-between gap-8">
                  <dt className="text-[var(--bs-muted)]">Delivery</dt>
                  <dd>
                    {new Intl.NumberFormat("en-NG", {
                      style: "currency",
                      currency: order.currencyCode,
                      maximumFractionDigits: 0,
                    }).format(order.deliveryFeeMinor / 100)}
                  </dd>
                </div>
                {order.discountMinor > 0 ? (
                  <div className="flex justify-between gap-8">
                    <dt className="text-[var(--bs-muted)]">Discount</dt>
                    <dd>
                      −
                      {new Intl.NumberFormat("en-NG", {
                        style: "currency",
                        currency: order.currencyCode,
                        maximumFractionDigits: 0,
                      }).format(order.discountMinor / 100)}
                    </dd>
                  </div>
                ) : null}
                {order.taxMinor > 0 ? (
                  <div className="flex justify-between gap-8">
                    <dt className="text-[var(--bs-muted)]">Tax</dt>
                    <dd>
                      {new Intl.NumberFormat("en-NG", {
                        style: "currency",
                        currency: order.currencyCode,
                        maximumFractionDigits: 0,
                      }).format(order.taxMinor / 100)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-8 border-t border-[var(--bs-line)] pt-2 text-base font-semibold">
                  <dt>Total</dt>
                  <dd>
                    {new Intl.NumberFormat("en-NG", {
                      style: "currency",
                      currency: order.currencyCode,
                      maximumFractionDigits: 0,
                    }).format(order.totalMinor / 100)}
                  </dd>
                </div>
              </dl>
            </section>

            <div className="grid gap-6 sm:grid-cols-2">
              <section className="bs-card p-5 sm:p-6">
                <p className="bs-kicker">Customer</p>
                <h2 className="bs-display mt-1 text-2xl">Guest details.</h2>
                <dl className="mt-4 grid gap-3 text-sm">
                  <div>
                    <dt className="bs-label">Name</dt>
                    <dd>{order.contactName}</dd>
                  </div>
                  <div>
                    <dt className="bs-label">Phone</dt>
                    <dd>{order.contactPhone ?? "Not provided"}</dd>
                  </div>
                  <div>
                    <dt className="bs-label">Email</dt>
                    <dd>{order.contactEmail ?? "Not provided"}</dd>
                  </div>
                </dl>
                <p className="mt-4 text-xs leading-relaxed text-[var(--bs-muted)]">
                  Guest checkout remains separate from operator accounts and internal staff data.
                </p>
              </section>

              <section className="bs-card p-5 sm:p-6">
                <p className="bs-kicker">Fulfilment</p>
                <h2 className="bs-display mt-1 text-2xl">
                  {order.fulfilmentMethod === "collection" ? "Collection" : "Delivery"}
                </h2>
                <dl className="mt-4 grid gap-3 text-sm">
                  {order.fulfilmentMethod === "delivery" ? (
                    <>
                      <div>
                        <dt className="bs-label">Zone</dt>
                        <dd>{order.deliveryZoneName ?? "Delivery zone"}</dd>
                      </div>
                      <div>
                        <dt className="bs-label">Address</dt>
                        <dd className="space-y-1">
                          {addressLines.length > 0
                            ? addressLines.map((line) => <p key={line}>{line}</p>)
                            : "Address captured at checkout."}
                        </dd>
                      </div>
                    </>
                  ) : (
                    <div>
                      <dt className="bs-label">Collection point</dt>
                      <dd>{order.collectionPointName ?? "Collection point"}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="bs-label">Requested for</dt>
                    <dd>
                      {order.requestedFor
                        ? formatOrderDate(order.requestedFor)
                        : "As soon as ready"}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>
          </div>

          <aside className="grid h-fit gap-6 lg:sticky lg:top-24">
            <section className="bs-card p-5 sm:p-6">
              <p className="bs-kicker">Operations</p>
              <h2 className="bs-display mt-1 text-2xl">Move the order forward.</h2>
              <p className="mt-2 mb-4 text-xs leading-relaxed text-[var(--bs-muted)]">
                Transitions are enforced by the API and RLS; duplicate or stale actions are
                rejected. Payment handling stays provider-neutral for future SC-PAY integration.
              </p>
              <OrderActionPanel
                orderId={order.id}
                status={order.status}
                fulfilmentMethod={order.fulfilmentMethod}
                allowedTransitions={order.allowedTransitions}
                canManage={canManage}
                operators={operators}
                assignedUserAccountId={order.assignedUserAccountId}
              />
            </section>

            <section className="bs-card p-5 sm:p-6">
              <p className="bs-kicker">Timeline</p>
              <h2 className="bs-display mt-1 text-2xl">Event history.</h2>
              <ol className="mt-5 grid gap-4">
                {(order.events ?? []).map((event, index) => (
                  <li
                    key={`${event.eventType}-${event.occurredAt}-${index}`}
                    className="flex gap-3"
                  >
                    <span
                      className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--bs-accent)]"
                      aria-hidden
                    />
                    <div>
                      <p className="text-sm font-medium">{orderEventLabel(event)}</p>
                      <p className="mt-0.5 text-xs text-[var(--bs-muted)]">
                        {formatOrderDate(event.occurredAt)} · {event.actorType}
                      </p>
                      {event.reason ? (
                        <p className="mt-1 rounded-lg bg-white/70 px-2.5 py-1.5 text-xs text-[var(--bs-muted)]">
                          {event.reason}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
              {order.cancelledAt ? (
                <p className="mt-4 text-xs text-[var(--bs-muted)]">
                  Cancelled {formatOrderDate(order.cancelledAt)}
                </p>
              ) : null}
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}

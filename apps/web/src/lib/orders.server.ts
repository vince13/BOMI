import type { CommerceOrderStatus } from "../../../../packages/contracts/src/storefront-commerce";

export interface OperatorOrderEvent {
  eventType: string;
  actorType: "customer" | "operator" | "system" | "storefront";
  occurredAt: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  reason?: string | null;
  assignedToName?: string | null;
}

export interface OperatorOrderLine {
  productId: string;
  variantId: string;
  sku: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  productName: string;
  variantName: string;
  optionValues: Record<string, unknown>;
}

export interface OperatorOrder {
  id: string;
  reference: string;
  status: CommerceOrderStatus;
  paymentStatus: string;
  currencyCode: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  fulfilmentMethod: "delivery" | "collection";
  requestedFor: string | null;
  placedAt: string;
  cancelledAt: string | null;
  storefrontId: string;
  storefrontName: string;
  storefrontSlug: string;
  businessId: string;
  branchId: string | null;
  branchName: string | null;
  contactName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  deliveryAddress: Record<string, unknown> | null;
  deliveryZoneName: string | null;
  collectionPointName: string | null;
  assignedUserAccountId: string | null;
  assignedToName: string | null;
  allowedTransitions: CommerceOrderStatus[];
  events?: OperatorOrderEvent[];
  lines: OperatorOrderLine[];
}

export interface OrderOperatorOption {
  id: string;
  displayName: string;
}

export const ORDER_STATUS_LABELS: Record<CommerceOrderStatus, string> = {
  pending: "New",
  confirmed: "Accepted",
  preparing: "Preparing",
  ready: "Ready",
  out_for_delivery: "Out for delivery",
  completed: "Completed",
  cancelled: "Cancelled",
  rejected: "Rejected",
};

export function orderStatusTone(
  status: CommerceOrderStatus,
): "neutral" | "good" | "warn" | "accent" {
  if (status === "pending") return "warn";
  if (status === "confirmed" || status === "preparing" || status === "out_for_delivery") {
    return "accent";
  }
  if (status === "ready" || status === "completed") return "good";
  return "neutral";
}

export function orderEventLabel(event: OperatorOrderEvent): string {
  if (event.eventType === "order_placed") return "Order placed";
  if (event.eventType === "order_assigned") {
    return event.assignedToName
      ? `Assigned to ${event.assignedToName}`
      : "Operator assignment updated";
  }
  if (event.eventType.startsWith("status_")) {
    const next = event.toStatus ?? event.eventType.slice("status_".length);
    const label = ORDER_STATUS_LABELS[next as CommerceOrderStatus] ?? next.replaceAll("_", " ");
    return `Status updated to ${label}`;
  }
  return event.eventType.replaceAll("_", " ");
}

export function orderActionLabel(
  from: CommerceOrderStatus,
  to: CommerceOrderStatus,
  fulfilment: "delivery" | "collection",
): string {
  if (to === "confirmed") return "Accept order";
  if (to === "preparing") return "Start preparing";
  if (to === "ready") return "Mark ready";
  if (to === "out_for_delivery") return "Send out for delivery";
  if (to === "completed") return fulfilment === "collection" ? "Mark collected" : "Mark delivered";
  if (to === "cancelled") return "Cancel order";
  if (to === "rejected") return "Reject order";
  return `${from} → ${to}`;
}

export function formatOrderDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function deliveryAddressLines(address: Record<string, unknown> | null): string[] {
  if (!address) return [];
  const keys = ["recipientName", "phone", "line1", "line2", "landmark", "instructions"];
  return keys
    .map((key) => address[key])
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0);
}

export function optionLabel(options: Record<string, unknown>): string {
  return Object.values(options)
    .filter((value) => typeof value === "string" || typeof value === "number")
    .map(String)
    .join(" · ");
}

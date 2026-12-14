import { StatusPill } from "../storefront/setup/SetupPrimitives";
import { ORDER_STATUS_LABELS, orderStatusTone } from "../../lib/orders.server";
import type { CommerceOrderStatus } from "../../../../../packages/contracts/src/storefront-commerce";

export function OrderStatusBadge({ status }: { status: CommerceOrderStatus }) {
  return (
    <StatusPill tone={orderStatusTone(status)}>
      {ORDER_STATUS_LABELS[status] ?? status.replaceAll("_", " ")}
    </StatusPill>
  );
}

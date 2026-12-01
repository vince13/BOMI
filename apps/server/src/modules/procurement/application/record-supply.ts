import type { OrganisationNodeType } from "@bomi/contracts";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export interface GoodsReceiptRequest {
  orderId: string;
  locationId: string;
}

export interface StockMovementRequest {
  scopeType: OrganisationNodeType;
  scopeId: string;
  itemId: string;
  kind: "transfer" | "issue" | "adjustment";
  quantity: string;
  sourceLocationId?: string;
  destinationLocationId?: string;
  reason?: string;
}

type SupplyFailure = "supply_access_not_granted" | "stock_on_hand_invalid";
type SupplyResult = { ok: true; id: string } | { ok: false; reason: SupplyFailure };

function supplyReason(error: unknown): SupplyFailure | null {
  if (!(error instanceof Error) || !("code" in error)) {
    return null;
  }
  const code = (error as { code?: string }).code;
  if (code === "23514" && error.message.includes("stock on hand cannot be negative")) {
    return "stock_on_hand_invalid";
  }
  if (code === "42501" || code === "23514" || code === "23505") {
    return "supply_access_not_granted";
  }
  return null;
}

/**
 * Receives one purchase order into one stock location.
 * The database checks procurement.receive. This argument has no actor id.
 * The receipt does not create an invoice, a payment, or a journal.
 */
export async function recordGoodsReceipt(
  client: SessionQueryClient,
  request: GoodsReceiptRequest,
): Promise<SupplyResult> {
  try {
    const recorded = await client.query<{ receipt_id: string }>(
      `SELECT bomi.record_goods_receipt($1::uuid, $2::uuid) AS receipt_id`,
      [request.orderId, request.locationId],
    );
    const id = recorded.rows[0]?.receipt_id;
    if (typeof id !== "string") {
      return { ok: false, reason: "supply_access_not_granted" };
    }
    return { ok: true, id };
  } catch (error) {
    const reason = supplyReason(error);
    if (reason) {
      return { ok: false, reason };
    }
    throw error;
  }
}

/**
 * Records one transfer, issue, or adjustment.
 * The database checks inventory.move or inventory.adjust. This argument has no actor id.
 */
export async function recordStockMovement(
  client: SessionQueryClient,
  request: StockMovementRequest,
): Promise<SupplyResult> {
  try {
    const recorded = await client.query<{ movement_id: string }>(
      `SELECT bomi.record_stock_movement($1, $2::uuid, $3::uuid, $4, $5::numeric, $6::uuid, $7::uuid, $8) AS movement_id`,
      [
        request.scopeType,
        request.scopeId,
        request.itemId,
        request.kind,
        request.quantity,
        request.sourceLocationId ?? null,
        request.destinationLocationId ?? null,
        request.reason ?? "",
      ],
    );
    const id = recorded.rows[0]?.movement_id;
    if (typeof id !== "string") {
      return { ok: false, reason: "supply_access_not_granted" };
    }
    return { ok: true, id };
  } catch (error) {
    const reason = supplyReason(error);
    if (reason) {
      return { ok: false, reason };
    }
    throw error;
  }
}

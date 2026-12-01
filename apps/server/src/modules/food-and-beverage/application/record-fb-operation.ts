import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export interface FoodProductionRequest {
  productId: string;
  locationId: string;
  yieldQuantity: string;
}

export interface FoodSettlementLine {
  accountId: string;
  debit: string;
  credit: string;
}

export interface FoodSettlementRequest {
  orderId: string;
  currencyCode: string;
  lines: FoodSettlementLine[];
}

type FoodFailure = "food_access_not_granted" | "food_settlement_mismatch";
type FoodResult = { ok: true; id: string } | { ok: false; reason: FoodFailure };

function foodReason(error: unknown): FoodFailure | null {
  if (!(error instanceof Error) || !("code" in error)) {
    return null;
  }
  const code = (error as { code?: string }).code;
  if (code === "23514" && error.message.includes("must match the order")) {
    return "food_settlement_mismatch";
  }
  if (code === "42501" || code === "23514" || code === "23505") {
    return "food_access_not_granted";
  }
  return null;
}

/**
 * Produces one batch through the shared stock movements.
 * The database checks the session actor. This argument has no actor id.
 */
export async function recordFoodProduction(
  client: SessionQueryClient,
  request: FoodProductionRequest,
): Promise<FoodResult> {
  try {
    const recorded = await client.query<{ batch_id: string }>(
      `SELECT bomi.record_fb_production($1::uuid, $2::uuid, $3::numeric) AS batch_id`,
      [request.productId, request.locationId, request.yieldQuantity],
    );
    const id = recorded.rows[0]?.batch_id;
    if (typeof id !== "string") {
      return { ok: false, reason: "food_access_not_granted" };
    }
    return { ok: true, id };
  } catch (error) {
    const reason = foodReason(error);
    if (reason) {
      return { ok: false, reason };
    }
    throw error;
  }
}

/**
 * Settles one service order through the shared ledger.
 * The database checks the session actor. This argument has no actor id.
 * The settlement does not move stock.
 */
export async function settleFoodService(
  client: SessionQueryClient,
  request: FoodSettlementRequest,
): Promise<FoodResult> {
  try {
    const recorded = await client.query<{ settlement_id: string }>(
      `SELECT bomi.settle_fb_service($1::uuid, $2, $3::jsonb) AS settlement_id`,
      [
        request.orderId,
        request.currencyCode,
        JSON.stringify(
          request.lines.map((line) => ({
            account_id: line.accountId,
            debit: line.debit,
            credit: line.credit,
          })),
        ),
      ],
    );
    const id = recorded.rows[0]?.settlement_id;
    if (typeof id !== "string") {
      return { ok: false, reason: "food_access_not_granted" };
    }
    return { ok: true, id };
  } catch (error) {
    const reason = foodReason(error);
    if (reason) {
      return { ok: false, reason };
    }
    throw error;
  }
}

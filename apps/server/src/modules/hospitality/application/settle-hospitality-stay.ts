import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export interface HospitalitySettlementLine {
  accountId: string;
  debit: string;
  credit: string;
}

export interface HospitalitySettlementRequest {
  departureId: string;
  currencyCode: string;
  lines: HospitalitySettlementLine[];
}

type HospitalityFailure = "hospitality_access_not_granted" | "hospitality_settlement_mismatch";
type HospitalityResult = { ok: true; id: string } | { ok: false; reason: HospitalityFailure };

function hospitalityReason(error: unknown): HospitalityFailure | null {
  if (!(error instanceof Error) || !("code" in error)) {
    return null;
  }
  const code = (error as { code?: string }).code;
  if (code === "23514" && error.message.includes("must match the reservation")) {
    return "hospitality_settlement_mismatch";
  }
  if (code === "42501" || code === "23514" || code === "23505") {
    return "hospitality_access_not_granted";
  }
  return null;
}

/**
 * Settles one departure through the shared ledger.
 * The database checks the session actor. This argument has no actor id.
 * The settlement does not move stock and does not create a food order.
 */
export async function settleHospitalityStay(
  client: SessionQueryClient,
  request: HospitalitySettlementRequest,
): Promise<HospitalityResult> {
  try {
    const recorded = await client.query<{ settlement_id: string }>(
      `SELECT bomi.settle_hospitality_stay($1::uuid, $2, $3::jsonb) AS settlement_id`,
      [
        request.departureId,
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
      return { ok: false, reason: "hospitality_access_not_granted" };
    }
    return { ok: true, id };
  } catch (error) {
    const reason = hospitalityReason(error);
    if (reason) {
      return { ok: false, reason };
    }
    throw error;
  }
}

import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export type ConstructionProgressMethod = "quantity" | "percentage" | "milestone";

export interface ConstructionProgressRequest {
  activityId: string;
  reportedOn: string;
  quantity: number;
  percentage: number;
  method: ConstructionProgressMethod;
  evidenceObjectId?: string | null;
  note?: string | null;
}

type ConstructionProgressFailure =
  "construction_access_not_granted" | "construction_progress_method_mismatch";
type ConstructionProgressResult =
  { ok: true; id: string } | { ok: false; reason: ConstructionProgressFailure };

function constructionProgressReason(error: unknown): ConstructionProgressFailure | null {
  if (!(error instanceof Error) || !("code" in error)) {
    return null;
  }
  const code = (error as { code?: string }).code;
  if (code === "23514" && error.message.includes("progress must use the activity method")) {
    return "construction_progress_method_mismatch";
  }
  if (code === "42501" || code === "23514" || code === "23505") {
    return "construction_access_not_granted";
  }
  return null;
}

/**
 * Reports progress for one activity.
 * The database checks the session actor. This argument has no actor id.
 * A report is not a verification and does not change the activity.
 */
export async function recordConstructionProgress(
  client: SessionQueryClient,
  request: ConstructionProgressRequest,
): Promise<ConstructionProgressResult> {
  try {
    const recorded = await client.query<{ report_id: string }>(
      `SELECT bomi.record_construction_progress(
         $1::uuid, $2::date, $3::numeric, $4::numeric, $5, $6::uuid, $7
       ) AS report_id`,
      [
        request.activityId,
        request.reportedOn,
        request.quantity,
        request.percentage,
        request.method,
        request.evidenceObjectId ?? null,
        request.note ?? null,
      ],
    );
    const id = recorded.rows[0]?.report_id;
    if (typeof id !== "string") {
      return { ok: false, reason: "construction_access_not_granted" };
    }
    return { ok: true, id };
  } catch (error) {
    const reason = constructionProgressReason(error);
    if (reason) {
      return { ok: false, reason };
    }
    throw error;
  }
}

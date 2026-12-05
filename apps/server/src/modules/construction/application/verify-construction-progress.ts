import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export type ConstructionVerificationOutcome =
  "accepted" | "accepted_with_observations" | "rejected";

export interface ConstructionVerificationRequest {
  reportId: string;
  outcome: ConstructionVerificationOutcome;
  quantity: number;
  percentage: number;
  evidenceObjectId?: string | null;
  note?: string | null;
}

type ConstructionVerificationFailure =
  | "construction_access_not_granted"
  | "construction_verification_is_self"
  | "construction_progress_already_verified";
type ConstructionVerificationResult =
  { ok: true; id: string } | { ok: false; reason: ConstructionVerificationFailure };

function constructionVerificationReason(error: unknown): ConstructionVerificationFailure | null {
  if (!(error instanceof Error) || !("code" in error)) {
    return null;
  }
  const code = (error as { code?: string }).code;
  if (code === "42501" && error.message.includes("the reporter cannot verify their own progress")) {
    return "construction_verification_is_self";
  }
  if (code === "23505") {
    return "construction_progress_already_verified";
  }
  if (code === "42501" || code === "23514") {
    return "construction_access_not_granted";
  }
  return null;
}

/**
 * Records a review or verification of one progress report.
 * The database checks the session actor. This argument has no actor id.
 * The verifier must not be the reporter and a verification does not change the report.
 */
export async function verifyConstructionProgress(
  client: SessionQueryClient,
  request: ConstructionVerificationRequest,
): Promise<ConstructionVerificationResult> {
  try {
    const recorded = await client.query<{ verification_id: string }>(
      `SELECT bomi.verify_construction_progress(
         $1::uuid, $2, $3::numeric, $4::numeric, $5::uuid, $6
       ) AS verification_id`,
      [
        request.reportId,
        request.outcome,
        request.quantity,
        request.percentage,
        request.evidenceObjectId ?? null,
        request.note ?? null,
      ],
    );
    const id = recorded.rows[0]?.verification_id;
    if (typeof id !== "string") {
      return { ok: false, reason: "construction_access_not_granted" };
    }
    return { ok: true, id };
  } catch (error) {
    const reason = constructionVerificationReason(error);
    if (reason) {
      return { ok: false, reason };
    }
    throw error;
  }
}

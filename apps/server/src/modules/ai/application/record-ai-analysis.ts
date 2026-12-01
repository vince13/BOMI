import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export interface AiAnalysisSource {
  sourceModule: string;
  sourceKind: string;
  sourceId: string;
}

export interface AiAnalysisRequest {
  analysisKind: string;
  scopeType: string;
  scopeId: string;
  modelVersionId: string;
  promptVersionId: string;
  assumptions: string;
  uncertainty: string;
  interpretation: string;
  sources: AiAnalysisSource[];
}

type AiResult = { ok: true; id: string } | { ok: false; reason: "ai_access_not_granted" };

/**
 * Records one AI analysis that cites existing records.
 * The database checks the session actor. This argument has no actor id.
 * The analysis does not post a journal, move stock, decide a task, or change evidence.
 */
export async function recordAiAnalysis(
  client: SessionQueryClient,
  request: AiAnalysisRequest,
): Promise<AiResult> {
  try {
    const recorded = await client.query<{ analysis_id: string }>(
      `SELECT bomi.record_ai_analysis(
         $1, $2, $3::uuid, $4::uuid, $5::uuid, $6, $7, $8, $9::jsonb
       ) AS analysis_id`,
      [
        request.analysisKind,
        request.scopeType,
        request.scopeId,
        request.modelVersionId,
        request.promptVersionId,
        request.assumptions,
        request.uncertainty,
        request.interpretation,
        JSON.stringify(
          request.sources.map((source) => ({
            source_module: source.sourceModule,
            source_kind: source.sourceKind,
            source_id: source.sourceId,
          })),
        ),
      ],
    );
    const id = recorded.rows[0]?.analysis_id;
    if (typeof id !== "string") {
      return { ok: false, reason: "ai_access_not_granted" };
    }
    return { ok: true, id };
  } catch (error) {
    if (error instanceof Error && "code" in error) {
      const code = (error as { code?: string }).code;
      if (code === "42501" || code === "23514" || code === "23505") {
        return { ok: false, reason: "ai_access_not_granted" };
      }
    }
    throw error;
  }
}

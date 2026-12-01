import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export interface ManagementReportSource {
  sourceModule: string;
  sourceKind: string;
  sourceId: string;
}

export interface ManagementReportRequest {
  reportKind: string;
  scopeType: string;
  scopeId: string;
  periodStart: string;
  periodEnd: string;
  title: string;
  sources: ManagementReportSource[];
}

type ReportingResult = { ok: true; id: string } | { ok: false; reason: "reporting_access_not_granted" };

/**
 * Prepares one management report that cites existing records.
 * The database checks the session actor. This argument has no actor id.
 * The report does not post a journal and does not move stock.
 */
export async function prepareManagementReport(
  client: SessionQueryClient,
  request: ManagementReportRequest,
): Promise<ReportingResult> {
  try {
    const recorded = await client.query<{ report_id: string }>(
      `SELECT bomi.prepare_management_report(
         $1, $2, $3::uuid, $4::date, $5::date, $6, $7::jsonb
       ) AS report_id`,
      [
        request.reportKind,
        request.scopeType,
        request.scopeId,
        request.periodStart,
        request.periodEnd,
        request.title,
        JSON.stringify(
          request.sources.map((source) => ({
            source_module: source.sourceModule,
            source_kind: source.sourceKind,
            source_id: source.sourceId,
          })),
        ),
      ],
    );
    const id = recorded.rows[0]?.report_id;
    if (typeof id !== "string") {
      return { ok: false, reason: "reporting_access_not_granted" };
    }
    return { ok: true, id };
  } catch (error) {
    if (error instanceof Error && "code" in error) {
      const code = (error as { code?: string }).code;
      if (code === "42501" || code === "23514" || code === "23505") {
        return { ok: false, reason: "reporting_access_not_granted" };
      }
    }
    throw error;
  }
}

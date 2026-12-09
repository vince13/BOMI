import { randomUUID } from "node:crypto";
import { Body, Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  consActivitySchema,
  consBoqLineSchema,
  consBoqVersionSchema,
  consDelaySchema,
  consProjectBudgetLineSchema,
  consProjectBudgetSchema,
  consProgressReportSchema,
  consProgressVerificationSchema,
  consProjectSchema,
  consSiteSchema,
  consWbsNodeSchema,
  consWorkPackageSchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { requirePermission } from "../modules/organisation/application/require-permission";
import { recordConstructionProgress } from "../modules/construction/application/record-construction-progress";
import { verifyConstructionProgress } from "../modules/construction/application/verify-construction-progress";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { ApiException } from "./api-exception";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";

@ApiTags("construction")
@ApiBearerAuth()
@Controller("api/v1/construction")
@UseGuards(AuthGuard)
export class ConstructionController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Post("projects")
  @HttpCode(201)
  async createProject(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consProjectSchema)) body: z.infer<typeof consProjectSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.manage_projects",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO construction_projects (
           tenant_id, project_code, name, client_label, project_type, contract_type,
           location_note, description, proposed_start_on, proposed_end_on, scope_type, scope_id, owner_user_account_id
         ) VALUES (
           bomi.current_tenant_id(), $1, $2, $3, $4, $5, $6, $7, $8::date, $9::date, $10, $11::uuid, bomi.current_user_account_id()
         )`,
        [
          body.projectCode,
          body.name,
          body.clientLabel,
          body.projectType,
          body.contractType ?? null,
          body.locationNote ?? null,
          body.description ?? null,
          body.proposedStartOn ?? null,
          body.proposedEndOn ?? null,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Post("sites")
  @HttpCode(201)
  async createSite(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consSiteSchema)) body: z.infer<typeof consSiteSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.manage_sites",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO construction_sites (tenant_id, project_id, site_code, name, access_note, scope_type, scope_id, owner_user_account_id)
         VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4, $5, $6::uuid, bomi.current_user_account_id())`,
        [body.projectId, body.siteCode, body.name, body.accessNote ?? null, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("wbs-nodes")
  @HttpCode(201)
  async createWbsNode(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consWbsNodeSchema)) body: z.infer<typeof consWbsNodeSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.manage_scope",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO construction_wbs_nodes (tenant_id, project_id, parent_id, code, name, scope_type, scope_id, owner_user_account_id)
         VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, $6::uuid, bomi.current_user_account_id())`,
        [body.projectId, body.parentId ?? null, body.code, body.name, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("work-packages")
  @HttpCode(201)
  async createWorkPackage(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consWorkPackageSchema)) body: z.infer<typeof consWorkPackageSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.manage_scope",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO construction_work_packages (
           tenant_id, project_id, wbs_node_id, code, name, responsible_party_label,
           planned_start_on, planned_end_on, scope_type, scope_id, owner_user_account_id
         ) VALUES (
           bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, $6::date, $7::date, $8, $9::uuid, bomi.current_user_account_id()
         )`,
        [
          body.projectId,
          body.wbsNodeId,
          body.code,
          body.name,
          body.responsiblePartyLabel ?? null,
          body.plannedStartOn ?? null,
          body.plannedEndOn ?? null,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Post("activities")
  @HttpCode(201)
  async createActivity(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consActivitySchema)) body: z.infer<typeof consActivitySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.manage_scope",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO construction_activities (
           tenant_id, work_package_id, code, name, planned_start_on, planned_end_on, duration_days,
           progress_method, acceptance_criteria, is_milestone, scope_type, scope_id, owner_user_account_id
         ) VALUES (
           bomi.current_tenant_id(), $1::uuid, $2, $3, $4::date, $5::date, $6, $7, $8, $9, $10, $11::uuid, bomi.current_user_account_id()
         )`,
        [
          body.workPackageId,
          body.code,
          body.name,
          body.plannedStartOn,
          body.plannedEndOn,
          body.durationDays,
          body.method,
          body.acceptanceCriteria,
          body.isMilestone ?? false,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Post("progress-reports")
  @HttpCode(201)
  async createProgressReport(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consProgressReportSchema)) body: z.infer<typeof consProgressReportSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const activityScope = await lookupActivityScope(client, body.activityId);
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.record_progress",
        scopeType: activityScope.scopeType,
        scopeId: activityScope.scopeId,
      });
      const result = await recordConstructionProgress(client, {
        activityId: body.activityId,
        reportedOn: body.reportedOn,
        quantity: body.quantity,
        percentage: body.percentage,
        method: body.method,
        evidenceObjectId: body.evidenceObjectId,
        note: body.note,
      });
      if (!result.ok) throw consRefusal(result.reason);
      return result;
    });
  }

  @Post("progress-verifications")
  @HttpCode(201)
  async createProgressVerification(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consProgressVerificationSchema))
    body: z.infer<typeof consProgressVerificationSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const reportScope = await lookupReportScope(client, body.reportId);
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.verify_progress",
        scopeType: reportScope.scopeType,
        scopeId: reportScope.scopeId,
      });
      const result = await verifyConstructionProgress(client, {
        reportId: body.reportId,
        outcome: body.outcome,
        quantity: body.quantity,
        percentage: body.percentage,
        evidenceObjectId: body.evidenceObjectId,
        note: body.note,
      });
      if (!result.ok) throw consRefusal(result.reason);
      return result;
    });
  }

  @Post("delays")
  @HttpCode(201)
  async createDelay(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consDelaySchema)) body: z.infer<typeof consDelaySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.record_delay",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO construction_delays (
           tenant_id, activity_id, reported_on, cause, responsible_party_label, duration_days,
           schedule_impact_days, mitigation, evidence_object_id, scope_type, scope_id, owner_user_account_id
         ) VALUES (
           bomi.current_tenant_id(), $1::uuid, $2::date, $3, $4, $5, $6, $7, $8::uuid, $9, $10::uuid, bomi.current_user_account_id()
         )`,
        [
          body.activityId,
          body.reportedOn,
          body.cause,
          body.responsiblePartyLabel ?? null,
          body.durationDays,
          body.scheduleImpactDays,
          body.mitigation ?? null,
          body.evidenceObjectId ?? null,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Post("boq-versions")
  @HttpCode(201)
  async createBoqVersion(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consBoqVersionSchema)) body: z.infer<typeof consBoqVersionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.manage_boq",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO construction_boq_versions (
           tenant_id, project_id, version_number, title, supersedes_id, scope_type, scope_id, owner_user_account_id
         ) VALUES (
           bomi.current_tenant_id(), $1::uuid, $2, $3, $4::uuid, $5, $6::uuid, bomi.current_user_account_id()
         )`,
        [
          body.projectId,
          body.versionNumber,
          body.title,
          body.supersedesId ?? null,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Post("boq-lines")
  @HttpCode(201)
  async createBoqLine(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consBoqLineSchema)) body: z.infer<typeof consBoqLineSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.manage_boq",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO construction_boq_lines (
           tenant_id, boq_version_id, line_number, description, unit, quantity, unit_rate,
           wbs_node_id, activity_id, scope_type, scope_id, owner_user_account_id
         ) VALUES (
           bomi.current_tenant_id(), $1::uuid, $2, $3, $4, $5, $6, $7::uuid, $8::uuid, $9, $10::uuid, bomi.current_user_account_id()
         )`,
        [
          body.boqVersionId,
          body.lineNumber,
          body.description,
          body.unit,
          body.quantity,
          body.unitRate,
          body.wbsNodeId ?? null,
          body.activityId ?? null,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Post("project-budgets")
  @HttpCode(201)
  async createProjectBudget(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consProjectBudgetSchema)) body: z.infer<typeof consProjectBudgetSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.manage_budget",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO construction_project_budgets (
           tenant_id, project_id, version_number, currency_code, finance_budget_id, supersedes_id,
           scope_type, scope_id, owner_user_account_id
         ) VALUES (
           bomi.current_tenant_id(), $1::uuid, $2, $3, $4::uuid, $5::uuid, $6, $7::uuid, bomi.current_user_account_id()
         )`,
        [
          body.projectId,
          body.versionNumber,
          body.currencyCode.toUpperCase(),
          body.financeBudgetId ?? null,
          body.supersedesId ?? null,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Post("project-budget-lines")
  @HttpCode(201)
  async createProjectBudgetLine(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(consProjectBudgetLineSchema))
    body: z.infer<typeof consProjectBudgetLineSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "construction_permission_grants",
        permissionCode: "construction.manage_budget",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO construction_project_budget_lines (
           tenant_id, project_budget_id, line_number, description, amount, boq_line_id,
           scope_type, scope_id, owner_user_account_id
         ) VALUES (
           bomi.current_tenant_id(), $1::uuid, $2, $3, $4, $5::uuid, $6, $7::uuid, bomi.current_user_account_id()
         )`,
        [
          body.projectBudgetId,
          body.lineNumber,
          body.description,
          body.amount,
          body.boqLineId ?? null,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }
}

async function lookupActivityScope(
  client: SessionQueryClient,
  activityId: string,
): Promise<{ scopeType: "legal_entity" | "business" | "brand" | "branch" | "location"; scopeId: string }> {
  const row = await client.query<{ scope_type: string; scope_id: string }>(
    `SELECT scope_type, scope_id FROM construction_activities WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [activityId],
  );
  const hit = row.rows[0];
  if (!hit?.scope_id) {
    throw new ApiException(400, "construction_activity_not_found", "Activity was not found.");
  }
  return { scopeType: hit.scope_type as "business", scopeId: hit.scope_id };
}

async function lookupReportScope(
  client: SessionQueryClient,
  reportId: string,
): Promise<{ scopeType: "legal_entity" | "business" | "brand" | "branch" | "location"; scopeId: string }> {
  const row = await client.query<{ scope_type: string; scope_id: string }>(
    `SELECT a.scope_type, a.scope_id
     FROM construction_progress_reports AS r
     JOIN construction_activities AS a ON a.tenant_id = r.tenant_id AND a.id = r.activity_id
     WHERE r.tenant_id = bomi.current_tenant_id() AND r.id = $1::uuid`,
    [reportId],
  );
  const hit = row.rows[0];
  if (!hit?.scope_id) {
    throw new ApiException(400, "construction_report_not_found", "Progress report was not found.");
  }
  return { scopeType: hit.scope_type as "business", scopeId: hit.scope_id };
}

function consRefusal(reason: string): ApiException {
  const permission =
    reason === "construction_access_not_granted" ||
    reason === "construction_verification_is_self" ||
    reason === "construction_progress_already_verified";
  return new ApiException(
    permission ? 403 : 400,
    reason,
    permission
      ? "Construction operation refused."
      : "Progress method does not match the activity.",
  );
}

async function insert(
  client: SessionQueryClient,
  sql: string,
  params: readonly unknown[],
): Promise<{ ok: true; id: string }> {
  const id = randomUUID();
  const withId = sql
    .replace(/\)\s+VALUES\s*\(/i, ", id) VALUES (")
    .replace(/\)\s*$/, `, $${params.length + 1}::uuid)`);
  await client.query(withId, [...params, id]);
  return { ok: true, id };
}
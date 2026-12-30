import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import {
  operationalExceptionRecordSchema,
  operationalExceptionReviewSchema,
} from "@bomi/validation";
import { z } from "zod";
import { ApiException } from "./api-exception";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";
import {
  requirePermission,
  type PermissionGrantTable,
  type PermissionScopeType,
} from "../modules/organisation/application/require-permission";
import {
  assertActorMayViewGroupReporting,
  assertScopeWithinOperatingBusiness,
} from "../modules/organisation/application/operating-context-enforcement";
import { ZodValidationPipe } from "./zod-validation.pipe";

const periodScopeSchema = z
  .object({
    scopeType: z.enum(["legal_entity", "business", "brand", "branch", "location"]),
    scopeId: z.string().uuid(),
    periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();
type PeriodScope = z.infer<typeof periodScopeSchema>;

const groupPeriodSchema = z
  .object({
    periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();

type MetricResult =
  | { status: "ok"; value: number | string }
  | { status: "unavailable"; reason: string };

@ApiTags("operational-reads")
@ApiBearerAuth()
@Controller("api/v1/operational/reporting")
@UseGuards(AuthGuard)
export class ReportingOperationalController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Post("exceptions")
  @HttpCode(201)
  @ApiCreatedResponse({
    description: "Records an exception against an existing record. Does not change that record.",
  })
  async recordException(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(operationalExceptionRecordSchema))
    body: z.infer<typeof operationalExceptionRecordSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "reporting_permission_grants",
        permissionCode: "reporting.record_exception",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      try {
        const result = await client.query<{ id: string }>(
          `SELECT bomi.record_operational_exception($1, $2, $3::uuid, $4, $5::uuid, $6) AS id`,
          [
            body.sourceModule,
            body.sourceKind,
            body.sourceId,
            body.scopeType,
            body.scopeId,
            body.description,
          ],
        );
        return { ok: true, id: result.rows[0]?.id ?? "" };
      } catch (error) {
        throw reportingRefusal(error);
      }
    });
  }

  @Post("exceptions/:id/reviews")
  @HttpCode(201)
  @ApiCreatedResponse({
    description: "Records a review by a different actor. Does not change the exception.",
  })
  async reviewException(
    @Req() request: RequestLike,
    @Param("id") exceptionId: string,
    @Body(new ZodValidationPipe(operationalExceptionReviewSchema))
    body: z.infer<typeof operationalExceptionReviewSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const exception = await client.query<{ scope_type: string; scope_id: string }>(
        `SELECT scope_type, scope_id FROM operational_exceptions
         WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [exceptionId],
      );
      const row = exception.rows[0];
      if (!row) {
        throw new ApiException(403, "exception_not_found", "Exception is not visible at this scope.");
      }
      await requirePermission(client, {
        table: "reporting_permission_grants",
        permissionCode: "reporting.review_exception",
        scopeType: row.scope_type as PermissionScopeType,
        scopeId: row.scope_id,
      });
      try {
        const result = await client.query<{ id: string }>(
          `SELECT bomi.review_operational_exception($1::uuid, $2) AS id`,
          [exceptionId, body.finding],
        );
        return { ok: true, id: result.rows[0]?.id ?? "" };
      } catch (error) {
        throw reportingRefusal(error);
      }
    });
  }

  @Get("group-operational-summary")
  @ApiOkResponse({
    description:
      "Tenant-scoped group KPIs across businesses the actor may read. Requires shared.view_group_reporting.",
  })
  async groupOperationalSummary(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(groupPeriodSchema)) query: z.infer<typeof groupPeriodSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await assertActorMayViewGroupReporting(client);
      const businesses = await client.query<{ id: string; name: string }>(
        `SELECT b.id, b.name
           FROM businesses AS b
          WHERE b.tenant_id = bomi.current_tenant_id() AND b.status = 'active'
          ORDER BY b.name`,
      );
      const included: string[] = [];
      const metrics: Record<string, MetricResult> = {};
      let invoiceTotal = 0;
      for (const business of businesses.rows) {
        const scope = { scopeType: "business" as const, scopeId: business.id, ...query };
        if (
          !(await actorHasPermission(
            client,
            "finance_permission_grants",
            "finance.read",
            "business",
            business.id,
          ))
        ) {
          continue;
        }
        included.push(business.name);
        const part = await metricSum(
          client,
          scope,
          "finance.read",
          "finance_permission_grants",
          "finance_invoices",
          "amount",
          periodCreatedSql("finance_invoices"),
        );
        if (part.status === "ok" && typeof part.value === "string") {
          invoiceTotal += Number(part.value);
        }
      }
      metrics.groupInvoiceAmountTotal = { status: "ok", value: String(invoiceTotal) };
      return {
        scope: "tenant_group",
        tenantId: (await client.query(`SELECT bomi.current_tenant_id()::text AS id`)).rows[0]?.id,
        businessesIncluded: included,
        periodStart: query.periodStart,
        periodEnd: query.periodEnd,
        metrics,
      };
    });
  }

  @Get("operational-summary")
  @ApiOkResponse({ description: "Read-only operational KPIs for a scope and period." })
  async operationalSummary(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(periodScopeSchema)) query: PeriodScope,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireReportingScope(client, query);
      const metrics: Record<string, MetricResult> = {};
      metrics.workflowSubmittedTasks = await metricCount(
        client,
        query,
        "workflow.read",
        "workflow_permission_grants",
        "workflow_tasks",
        `${periodCreatedSql("workflow_tasks")} AND workflow_tasks.status = 'submitted'`,
      );
      metrics.workflowTotalTasks = await metricCount(
        client,
        query,
        "workflow.read",
        "workflow_permission_grants",
        "workflow_tasks",
        periodCreatedSql("workflow_tasks"),
      );
      metrics.openExceptions = await metricCount(
        client,
        query,
        "reporting.read",
        "reporting_permission_grants",
        "operational_exceptions",
        periodCreatedSql("operational_exceptions"),
      );
      metrics.invoiceCount = await metricCount(
        client,
        query,
        "finance.read",
        "finance_permission_grants",
        "finance_invoices",
        periodCreatedSql("finance_invoices"),
      );
      metrics.invoiceAmountTotal = await metricSum(
        client,
        query,
        "finance.read",
        "finance_permission_grants",
        "finance_invoices",
        "amount",
        periodCreatedSql("finance_invoices"),
      );
      metrics.paymentAmountTotal = await metricSum(
        client,
        query,
        "finance.read",
        "finance_permission_grants",
        "finance_payments",
        "amount",
        periodCreatedSql("finance_payments"),
      );
      metrics.postedJournalCount = await metricCount(
        client,
        query,
        "finance.read",
        "finance_permission_grants",
        "finance_journals",
        periodCreatedSql("finance_journals"),
      );
      metrics.procurementOrderCount = await metricCount(
        client,
        query,
        "procurement.read",
        "procurement_permission_grants",
        "procurement_orders",
        periodCreatedSql("procurement_orders"),
      );
      metrics.procurementRequisitionCount = await metricCount(
        client,
        query,
        "procurement.read",
        "procurement_permission_grants",
        "procurement_requisitions",
        periodCreatedSql("procurement_requisitions"),
      );
      metrics.inventoryMovementCount = await metricCount(
        client,
        query,
        "inventory.read",
        "inventory_permission_grants",
        "inventory_movements",
        periodCreatedSql("inventory_movements"),
      );
      metrics.fbSettlementCount = await metricCount(
        client,
        query,
        "food_and_beverage.read",
        "fb_permission_grants",
        "fb_service_settlements",
        periodCreatedSql("fb_service_settlements"),
      );
      return {
        scope: { type: query.scopeType, id: query.scopeId },
        period: { start: query.periodStart, end: query.periodEnd },
        metrics,
      };
    });
  }

  @Get("finance-reconciliation")
  @ApiOkResponse({
    description:
      "Read-only finance reconciliation: invoice settlement and ledger activity for a scope and period.",
  })
  async financeReconciliation(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(periodScopeSchema)) query: PeriodScope,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "finance_permission_grants",
        permissionCode: "finance.read",
        scopeType: query.scopeType,
        scopeId: query.scopeId,
      });

      const invoices = await client.query<{
        id: string;
        amount: string;
        currency_code: string;
        description: string;
        created_at: string;
        paid_total: string | null;
      }>(
        `SELECT invoice.id, invoice.amount, invoice.currency_code, invoice.description, invoice.created_at,
                COALESCE(pay.paid_total, 0)::text AS paid_total
         FROM finance_invoices AS invoice
         LEFT JOIN (
           SELECT invoice_id, SUM(amount) AS paid_total
           FROM finance_payments
           WHERE tenant_id = bomi.current_tenant_id()
             AND scope_type = $1 AND scope_id = $2::uuid
           GROUP BY invoice_id
         ) AS pay ON pay.invoice_id = invoice.id
         WHERE invoice.tenant_id = bomi.current_tenant_id()
           AND invoice.scope_type = $1 AND invoice.scope_id = $2::uuid
           AND invoice.created_at::date BETWEEN $3::date AND $4::date
         ORDER BY invoice.created_at, invoice.id`,
        [query.scopeType, query.scopeId, query.periodStart, query.periodEnd],
      );

      const invoiceRows = invoices.rows.map((row) => {
        const amount = Number(row.amount);
        const paid = Number(row.paid_total ?? 0);
        let settlement: "unmatched" | "partial" | "matched";
        if (paid <= 0) settlement = "unmatched";
        else if (paid < amount) settlement = "partial";
        else settlement = "matched";
        return {
          invoiceId: row.id,
          description: row.description,
          currencyCode: row.currency_code,
          invoiceAmount: row.amount,
          paidAmount: row.paid_total ?? "0",
          settlement,
          createdAt: row.created_at,
        };
      });

      const ledger = await client.query<{
        account_id: string;
        code: string;
        name: string;
        debit_total: string;
        credit_total: string;
      }>(
        `SELECT account.id AS account_id, account.code, account.name,
                COALESCE(SUM(line.debit_amount), 0)::text AS debit_total,
                COALESCE(SUM(line.credit_amount), 0)::text AS credit_total
         FROM finance_ledger_accounts AS account
         LEFT JOIN finance_journal_lines AS line
           ON line.account_id = account.id AND line.tenant_id = account.tenant_id
         LEFT JOIN finance_journals AS journal
           ON journal.id = line.journal_id AND journal.tenant_id = line.tenant_id
           AND journal.created_at::date BETWEEN $3::date AND $4::date
         WHERE account.tenant_id = bomi.current_tenant_id()
           AND account.scope_type = $1 AND account.scope_id = $2::uuid
         GROUP BY account.id, account.code, account.name
         ORDER BY account.code`,
        [query.scopeType, query.scopeId, query.periodStart, query.periodEnd],
      );

      const journalActivity = await client.query<{ journal_count: string; line_count: string }>(
        `SELECT COUNT(DISTINCT journal.id)::text AS journal_count,
                COUNT(line.id)::text AS line_count
         FROM finance_journals AS journal
         LEFT JOIN finance_journal_lines AS line
           ON line.journal_id = journal.id AND line.tenant_id = journal.tenant_id
         WHERE journal.tenant_id = bomi.current_tenant_id()
           AND journal.scope_type = $1 AND journal.scope_id = $2::uuid
           AND journal.created_at::date BETWEEN $3::date AND $4::date`,
        [query.scopeType, query.scopeId, query.periodStart, query.periodEnd],
      );

      return {
        scope: { type: query.scopeType, id: query.scopeId },
        period: { start: query.periodStart, end: query.periodEnd },
        criteria: {
          invoiceSettlement:
            "Matched — payments for the invoice add up to at least the invoice amount. Partially paid — at least one payment exists but the total is still below the invoice. Unpaid — no payments are linked to the invoice.",
          ledgerTotals:
            "For each ledger account, we total debit and credit amounts from journal entries posted between your chosen start and end dates.",
        },
        invoices: invoiceRows,
        ledgerAccounts: ledger.rows.map((row) => ({
          accountId: row.account_id,
          code: row.code,
          name: row.name,
          debitTotal: row.debit_total,
          creditTotal: row.credit_total,
        })),
        journalActivity: {
          postedJournalCount: journalActivity.rows[0]?.journal_count ?? "0",
          journalLineCount: journalActivity.rows[0]?.line_count ?? "0",
        },
      };
    });
  }
}

function reportingRefusal(error: unknown): ApiException {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("reporting access is not granted") || message.includes("42501")) {
    return new ApiException(403, "reporting_access_not_granted", "Reporting operation refused.");
  }
  if (message.includes("different actor")) {
    return new ApiException(403, "exception_self_review", "You cannot review your own exception.");
  }
  if (message.includes("report source")) {
    return new ApiException(400, "exception_source_invalid", "Cited record is not valid at this scope.");
  }
  return new ApiException(400, "reporting_request_invalid", "Request is not valid for reporting.");
}

async function requireReportingScope(client: SessionQueryClient, query: PeriodScope): Promise<void> {
  await requirePermission(client, {
    table: "reporting_permission_grants",
    permissionCode: "reporting.read",
    scopeType: query.scopeType,
    scopeId: query.scopeId,
  });
  await assertScopeWithinOperatingBusiness(client, query.scopeType, query.scopeId);
}

function periodCreatedSql(table: string): string {
  return `${table}.created_at::date BETWEEN $3::date AND $4::date`;
}

async function actorHasPermission(
  client: SessionQueryClient,
  grantTable: PermissionGrantTable,
  permissionCode: string,
  scopeType: PermissionScopeType,
  scopeId: string,
): Promise<boolean> {
  const result = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM ${grantTable} AS g
       JOIN permissions AS p ON p.id = g.permission_id
       WHERE g.tenant_id = bomi.current_tenant_id()
         AND g.actor_user_account_id = bomi.current_user_account_id()
         AND p.code = $1 AND g.scope_type = $2 AND g.scope_id = $3::uuid
         AND g.status = 'active'
     ) AS allowed`,
    [permissionCode, scopeType, scopeId],
  );
  return result.rows[0]?.allowed === true;
}

async function metricCount(
  client: SessionQueryClient,
  query: PeriodScope,
  permission: string,
  grantTable: PermissionGrantTable,
  table: string,
  whereExtra: string,
): Promise<MetricResult> {
  if (!(await actorHasPermission(client, grantTable, permission, query.scopeType, query.scopeId))) {
    return { status: "unavailable", reason: "permission_denied" };
  }
  const result = await client.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM ${table}
     WHERE ${table}.tenant_id = bomi.current_tenant_id()
       AND ${table}.scope_type = $1 AND ${table}.scope_id = $2::uuid
       AND ${whereExtra}`,
    [query.scopeType, query.scopeId, query.periodStart, query.periodEnd],
  );
  return { status: "ok", value: Number(result.rows[0]?.count ?? 0) };
}

async function metricSum(
  client: SessionQueryClient,
  query: PeriodScope,
  permission: string,
  grantTable: PermissionGrantTable,
  table: string,
  column: string,
  whereExtra: string,
): Promise<MetricResult> {
  if (!(await actorHasPermission(client, grantTable, permission, query.scopeType, query.scopeId))) {
    return { status: "unavailable", reason: "permission_denied" };
  }
  const result = await client.query<{ total: string | null }>(
    `SELECT COALESCE(SUM(${table}.${column}), 0)::text AS total FROM ${table}
     WHERE ${table}.tenant_id = bomi.current_tenant_id()
       AND ${table}.scope_type = $1 AND ${table}.scope_id = $2::uuid
       AND ${whereExtra}`,
    [query.scopeType, query.scopeId, query.periodStart, query.periodEnd],
  );
  return { status: "ok", value: result.rows[0]?.total ?? "0" };
}
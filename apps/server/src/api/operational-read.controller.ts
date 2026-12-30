import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  archiveVisibilitySql,
  operationalListQuerySchema,
  purchaseOrderLinesQuerySchema,
  readOperatingBusinessIdForLists,
  scopeSql,
  searchSql,
  type OperationalListQuery,
  type PurchaseOrderLinesQuery,
} from "./operational-list-query";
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
import { effectivePermissionsForSessionActor } from "../modules/organisation/application/list-effective-permission-grants";
import {
  inventoryOperationalSummary,
  listInventoryCountVariances,
  listInventoryItemInsights,
  listPurchaseOrderStatus,
} from "../modules/inventory/application/operational-insights";
import {
  listProcurementPurchaseOrderDocumentLines,
  listProcurementPurchaseOrderDocuments,
} from "../modules/procurement/application/list-purchase-order-documents";
import { ZodValidationPipe } from "./zod-validation.pipe";

const querySchema = operationalListQuerySchema;
type Query = OperationalListQuery;

interface ReadRoute {
  path: string;
  table: string;
  permission: string;
  grantTable: PermissionGrantTable;
  order: string;
  searchColumns?: readonly string[];
  supportsArchive?: boolean;
}

const routes: readonly ReadRoute[] = [
  {
    path: "finance/ledger-accounts",
    table: "finance_ledger_accounts",
    permission: "finance.read",
    grantTable: "finance_permission_grants",
    order: "created_at, id",
    searchColumns: ["code", "name"],
  },
  {
    path: "finance/journals",
    table: "finance_journals",
    permission: "finance.read",
    grantTable: "finance_permission_grants",
    order: "created_at, id",
  },
  {
    path: "finance/journal-lines",
    table: "finance_journal_lines",
    permission: "finance.read",
    grantTable: "finance_permission_grants",
    order: "created_at, id",
  },
  {
    path: "finance/invoices",
    table: "finance_invoices",
    permission: "finance.read",
    grantTable: "finance_permission_grants",
    order: "created_at, id",
  },
  {
    path: "finance/payments",
    table: "finance_payments",
    permission: "finance.read",
    grantTable: "finance_permission_grants",
    order: "created_at, id",
  },
  {
    path: "finance/budgets",
    table: "finance_budgets",
    permission: "finance.read",
    grantTable: "finance_permission_grants",
    order: "created_at, id",
  },
  {
    path: "finance/commitments",
    table: "finance_commitments",
    permission: "finance.read",
    grantTable: "finance_permission_grants",
    order: "created_at, id",
  },
  {
    path: "procurement/suppliers",
    table: "procurement_suppliers",
    permission: "procurement.read",
    grantTable: "procurement_permission_grants",
    order: "created_at, id",
    searchColumns: ["name"],
    supportsArchive: true,
  },
  {
    path: "procurement/requisitions",
    table: "procurement_requisitions",
    permission: "procurement.read",
    grantTable: "procurement_permission_grants",
    order: "created_at, id",
  },
  {
    path: "procurement/orders",
    table: "procurement_orders",
    permission: "procurement.read",
    grantTable: "procurement_permission_grants",
    order: "created_at, id",
  },
  {
    path: "procurement/receipts",
    table: "procurement_receipts",
    permission: "procurement.read",
    grantTable: "procurement_permission_grants",
    order: "created_at, id",
  },
  {
    path: "procurement/invoice-matches",
    table: "procurement_invoice_matches",
    permission: "procurement.read",
    grantTable: "procurement_permission_grants",
    order: "created_at, id",
  },
  {
    path: "inventory/items",
    table: "inventory_items",
    permission: "inventory.read",
    grantTable: "inventory_permission_grants",
    order: "created_at, id",
    searchColumns: ["name", "sku"],
    supportsArchive: true,
  },
  {
    path: "inventory/locations",
    table: "inventory_locations",
    permission: "inventory.read",
    grantTable: "inventory_permission_grants",
    order: "created_at, id",
    searchColumns: ["name"],
    supportsArchive: true,
  },
  {
    path: "inventory/movements",
    table: "inventory_movements",
    permission: "inventory.read",
    grantTable: "inventory_permission_grants",
    order: "created_at, id",
  },
  {
    path: "inventory/counts",
    table: "inventory_counts",
    permission: "inventory.read",
    grantTable: "inventory_permission_grants",
    order: "created_at, id",
  },
  {
    path: "assets",
    table: "assets",
    permission: "asset.read",
    grantTable: "asset_permission_grants",
    order: "created_at, id",
  },
  {
    path: "fb/products",
    table: "fb_products",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
    searchColumns: ["name"],
  },
  {
    path: "fb/recipe-lines",
    table: "fb_recipe_lines",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
  },
  {
    path: "fb/menus",
    table: "fb_menus",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
    searchColumns: ["name"],
  },
  {
    path: "fb/menu-products",
    table: "fb_menu_products",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
  },
  {
    path: "fb/service-orders",
    table: "fb_service_orders",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
    searchColumns: ["description"],
  },
  {
    path: "fb/service-lines",
    table: "fb_service_lines",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
  },
  {
    path: "fb/production",
    table: "fb_production_batches",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
  },
  {
    path: "fb/production-consumptions",
    table: "fb_production_consumptions",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
  },
  {
    path: "fb/waste",
    table: "fb_waste_records",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
  },
  {
    path: "fb/settlements",
    table: "fb_service_settlements",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
  },
  {
    path: "fb/dispatches",
    table: "fb_dispatches",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
  },
  {
    path: "fb/returns",
    table: "fb_returns",
    permission: "food_and_beverage.read",
    grantTable: "fb_permission_grants",
    order: "created_at, id",
  },
  {
    path: "hosp/room-categories",
    table: "hospitality_room_categories",
    permission: "hospitality.read",
    grantTable: "hospitality_permission_grants",
    order: "created_at, id",
    searchColumns: ["name"],
  },
  {
    path: "hosp/rooms",
    table: "hospitality_rooms",
    permission: "hospitality.read",
    grantTable: "hospitality_permission_grants",
    order: "created_at, id",
    searchColumns: ["room_number"],
  },
  {
    path: "hosp/guests",
    table: "hospitality_guests",
    permission: "hospitality.read",
    grantTable: "hospitality_permission_grants",
    order: "created_at, id",
    searchColumns: ["display_name"],
  },
  {
    path: "hosp/reservations",
    table: "hospitality_reservations",
    permission: "hospitality.read",
    grantTable: "hospitality_permission_grants",
    order: "created_at, id",
    searchColumns: ["source_label"],
  },
  {
    path: "hosp/reservation-cancellations",
    table: "hospitality_reservation_cancellations",
    permission: "hospitality.read",
    grantTable: "hospitality_permission_grants",
    order: "created_at, id",
  },
  {
    path: "hosp/stays",
    table: "hospitality_stays",
    permission: "hospitality.read",
    grantTable: "hospitality_permission_grants",
    order: "created_at, id",
  },
  {
    path: "hosp/departures",
    table: "hospitality_departures",
    permission: "hospitality.read",
    grantTable: "hospitality_permission_grants",
    order: "created_at, id",
  },
  {
    path: "hosp/stay-settlements",
    table: "hospitality_stay_settlements",
    permission: "hospitality.read",
    grantTable: "hospitality_permission_grants",
    order: "created_at, id",
  },
  {
    path: "hosp/housekeeping",
    table: "hospitality_housekeeping",
    permission: "hospitality.read",
    grantTable: "hospitality_permission_grants",
    order: "created_at, id",
  },
  {
    path: "hosp/guest-requests",
    table: "hospitality_guest_requests",
    permission: "hospitality.read",
    grantTable: "hospitality_permission_grants",
    order: "created_at, id",
  },
  {
    path: "cons/projects",
    table: "construction_projects",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "created_at, id",
    searchColumns: ["project_code", "name", "client_label"],
  },
  {
    path: "cons/sites",
    table: "construction_sites",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "created_at, id",
    searchColumns: ["site_code", "name"],
  },
  {
    path: "cons/wbs-nodes",
    table: "construction_wbs_nodes",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "created_at, id",
    searchColumns: ["code", "name"],
  },
  {
    path: "cons/work-packages",
    table: "construction_work_packages",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "created_at, id",
    searchColumns: ["code", "name"],
  },
  {
    path: "cons/activities",
    table: "construction_activities",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "created_at, id",
    searchColumns: ["code", "name"],
  },
  {
    path: "cons/progress-reports",
    table: "construction_progress_reports",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "created_at, id",
  },
  {
    path: "cons/progress-verifications",
    table: "construction_progress_verifications",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "created_at, id",
  },
  {
    path: "cons/delays",
    table: "construction_delays",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "created_at, id",
    searchColumns: ["cause"],
  },
  {
    path: "cons/boq-versions",
    table: "construction_boq_versions",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "version_number, id",
    searchColumns: ["title"],
  },
  {
    path: "cons/boq-lines",
    table: "construction_boq_lines",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "line_number, id",
    searchColumns: ["description"],
  },
  {
    path: "cons/project-budgets",
    table: "construction_project_budgets",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "version_number, id",
  },
  {
    path: "cons/project-budget-lines",
    table: "construction_project_budget_lines",
    permission: "construction.read",
    grantTable: "construction_permission_grants",
    order: "line_number, id",
    searchColumns: ["description"],
  },
  {
    path: "ai/model-versions",
    table: "ai_model_versions",
    permission: "ai.read",
    grantTable: "ai_permission_grants",
    order: "created_at, id",
    searchColumns: ["provider_label", "version_label"],
  },
  {
    path: "ai/prompt-versions",
    table: "ai_prompt_versions",
    permission: "ai.read",
    grantTable: "ai_permission_grants",
    order: "created_at, id",
  },
  {
    path: "ai/analyses",
    table: "ai_analyses",
    permission: "ai.read",
    grantTable: "ai_permission_grants",
    order: "created_at, id",
    searchColumns: ["analysis_kind"],
  },
  {
    path: "ai/analysis-sources",
    table: "ai_analysis_sources",
    permission: "ai.read",
    grantTable: "ai_permission_grants",
    order: "created_at, id",
    searchColumns: ["source_module", "source_kind"],
  },
  {
    path: "ai/configuration-proposals",
    table: "ai_configuration_proposals",
    permission: "ai.read",
    grantTable: "ai_permission_grants",
    order: "created_at, id",
  },
  {
    path: "workflow/decisions",
    table: "workflow_decisions",
    permission: "workflow.read",
    grantTable: "workflow_permission_grants",
    order: "created_at, id",
  },
  {
    path: "exceptions",
    table: "operational_exceptions",
    permission: "reporting.read",
    grantTable: "reporting_permission_grants",
    order: "created_at, id",
  },
];

@ApiTags("operational-reads")
@ApiBearerAuth()
@Controller("api/v1/operational")
@UseGuards(AuthGuard)
export class OperationalReadController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get("effective-permissions")
  @ApiOkResponse({
    description: "The current actor's active exact-node grants; never another actor's grants.",
  })
  async effectivePermissions(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      effectivePermissionsForSessionActor(client),
    );
  }

  @Get("inventory/item-insights")
  @ApiOkResponse({
    description:
      "Per active stock item: total on-hand quantity, issues in the last 30 days, and inbound receipts in the last 30 days.",
  })
  async inventoryItemInsights(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(querySchema)) query: Query,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await checkScope(client, query, "inventory.read", "inventory_permission_grants");
      const operatingBusinessId = await readOperatingBusinessIdForLists(client);
      return listInventoryItemInsights(client, query, operatingBusinessId);
    });
  }

  @Get("inventory/operational-summary")
  @ApiOkResponse({
    description:
      "Inventory and procurement visibility summary (counts only; no reorder thresholds in schema).",
  })
  async inventorySummary(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(querySchema)) query: Query,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await checkScope(client, query, "inventory.read", "inventory_permission_grants");
      const operatingBusinessId = await readOperatingBusinessIdForLists(client);
      return inventoryOperationalSummary(client, query, operatingBusinessId);
    });
  }

  @Get("inventory/count-variances")
  @ApiOkResponse({
    description: "Stock counts where counted quantity differs from on-hand at count time.",
  })
  async countVariances(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(querySchema)) query: Query,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await checkScope(client, query, "inventory.read", "inventory_permission_grants");
      const operatingBusinessId = await readOperatingBusinessIdForLists(client);
      return listInventoryCountVariances(client, query, operatingBusinessId);
    });
  }

  @Get("procurement/purchase-order-status")
  @ApiOkResponse({
    description: "Purchase orders with item and supplier names and receipt fulfillment status.",
  })
  async purchaseOrderStatus(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(querySchema)) query: Query,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await checkScope(client, query, "procurement.read", "procurement_permission_grants");
      const operatingBusinessId = await readOperatingBusinessIdForLists(client);
      return listPurchaseOrderStatus(client, query, operatingBusinessId);
    });
  }

  @Get("procurement/purchase-order-documents")
  @ApiOkResponse({
    description:
      "Multi-line purchase order headers (including form-originated orders) with supplier and fulfilment summary.",
  })
  async purchaseOrderDocuments(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(querySchema)) query: Query,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await checkScope(client, query, "procurement.read", "procurement_permission_grants");
      const operatingBusinessId = await readOperatingBusinessIdForLists(client);
      return listProcurementPurchaseOrderDocuments(client, query, operatingBusinessId);
    });
  }

  @Get("procurement/purchase-order-document-lines")
  @ApiOkResponse({
    description: "Lines for a multi-line purchase order document.",
  })
  async purchaseOrderDocumentLines(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(purchaseOrderLinesQuerySchema))
    query: PurchaseOrderLinesQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await checkScope(client, query, "procurement.read", "procurement_permission_grants");
      const operatingBusinessId = await readOperatingBusinessIdForLists(client);
      return listProcurementPurchaseOrderDocumentLines(
        client,
        query,
        query.purchaseOrderId,
        operatingBusinessId,
      );
    });
  }

  @Get("inventory/stock-levels")
  @ApiOkResponse({
    description: "Read-only stock-on-hand computed from immutable inventory movements.",
  })
  async stockLevels(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(querySchema)) query: Query,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await checkScope(client, query, "inventory.read", "inventory_permission_grants");
      const operatingBusinessId = await readOperatingBusinessIdForLists(client);
      const params: unknown[] = [];
      const scope = scopeSql(query, params, "item.scope_type", "item.scope_id", operatingBusinessId);
      const limitIndex = params.length + 1;
      params.push(query.limit, query.offset);
      const result = await client.query(
        `SELECT item.id AS item_id, item.name AS item_name, item.scope_type, item.scope_id,
           location.id AS location_id, location.name AS location_name,
           COALESCE(SUM(CASE WHEN movement.destination_location_id = location.id THEN movement.quantity ELSE 0 END), 0)
             - COALESCE(SUM(CASE WHEN movement.source_location_id = location.id THEN movement.quantity ELSE 0 END), 0) AS on_hand_quantity
         FROM inventory_items item
         JOIN inventory_locations location ON location.tenant_id = item.tenant_id
           AND location.scope_type = item.scope_type AND location.scope_id = item.scope_id
         LEFT JOIN inventory_movements movement ON movement.tenant_id = item.tenant_id AND movement.item_id = item.id
           AND (movement.source_location_id = location.id OR movement.destination_location_id = location.id)
         WHERE item.tenant_id = bomi.current_tenant_id()
           AND location.tenant_id = bomi.current_tenant_id()
           AND item.archived_at IS NULL
           AND location.archived_at IS NULL${scope}
         GROUP BY item.id, item.name, item.scope_type, item.scope_id, location.id, location.name
         ORDER BY item.name, location.name, item.id, location.id
         LIMIT $${limitIndex} OFFSET $${limitIndex + 1}`,
        params,
      );
      return result.rows;
    });
  }

  @Get("permissions/workflow-catalogue")
  @ApiOkResponse({
    description:
      "Global workflow permission codes for delegation UI (authenticated session; reference data only).",
  })
  async workflowPermissionCatalogue(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const result = await client.query<{ id: string; code: string }>(
        `SELECT id, code FROM permissions WHERE code LIKE 'workflow.%' ORDER BY code`,
      );
      return result.rows;
    });
  }

  @Get("workflow/active-grants")
  @ApiOkResponse({
    description:
      "Active workflow permission grants in the tenant (for escalation recipient eligibility in the PWA). RLS limits to current tenant.",
  })
  async workflowActiveGrants(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const result = await client.query<{
        actor_user_account_id: string;
        code: string;
        scope_type: string;
        scope_id: string | null;
      }>(
        `SELECT access_grant.actor_user_account_id::text,
                permission.code,
                access_grant.scope_type,
                access_grant.scope_id::text
           FROM workflow_permission_grants AS access_grant
           JOIN permissions AS permission ON permission.id = access_grant.permission_id
          WHERE access_grant.tenant_id = bomi.current_tenant_id()
            AND access_grant.status = 'active'
            AND permission.code LIKE 'workflow.%'
          ORDER BY access_grant.actor_user_account_id, permission.code`,
      );
      return result.rows;
    });
  }
}

// Register bounded read-only routes over accepted tables. RLS remains authoritative;
// no table name, order clause, tenant, actor, or permission comes from request input.
for (const route of routes) {
  const prototype = OperationalReadController.prototype as unknown as Record<string, unknown>;
  prototype[route.path] = async function (
    this: OperationalReadController,
    request: RequestLike,
    query: Query,
  ) {
    const runner = (this as unknown as { runner: AuthorisedRequestRunner }).runner;
    return runner.withSession(request, async ({ client }) => {
      await checkScope(client, query, route.permission, route.grantTable);
      const operatingBusinessId = await readOperatingBusinessIdForLists(client);
      const params: unknown[] = [];
      const scope = scopeSql(
        query,
        params,
        `${route.table}.scope_type`,
        `${route.table}.scope_id`,
        operatingBusinessId,
      );
      const search = searchSql(query, params, route.table, route.searchColumns ?? []);
      const archive =
        route.supportsArchive === true ? archiveVisibilitySql(query, route.table) : "";
      const limitIndex = params.length + 1;
      params.push(query.limit, query.offset);
      const result = await client.query(
        `SELECT ${route.table}.* FROM ${route.table} WHERE ${route.table}.tenant_id = bomi.current_tenant_id()${scope}${archive}${search}
         ORDER BY ${route.order} LIMIT $${limitIndex} OFFSET $${limitIndex + 1}`,
        params,
      );
      return result.rows;
    });
  };
  const descriptor = Object.getOwnPropertyDescriptor(prototype, route.path)!;
  Get(route.path)(prototype, route.path, descriptor);
  ApiOkResponse({ description: `Read-only ${route.table} rows visible to this actor.` })(
    prototype,
    route.path,
    descriptor,
  );
  Req()(prototype, route.path, 0);
  Query(new ZodValidationPipe(querySchema))(prototype, route.path, 1);
}

async function checkScope(
  client: SessionQueryClient,
  query: Query,
  permissionCode: string,
  table: PermissionGrantTable,
): Promise<void> {
  if (query.scopeType && query.scopeId) {
    await requirePermission(client, {
      table,
      permissionCode,
      scopeType: query.scopeType as PermissionScopeType,
      scopeId: query.scopeId,
    });
    return;
  }
  const operating = await client.query<{ id: string | null }>(
    `SELECT NULLIF(btrim(current_setting('bomi.operating_business_id', true)), '')::uuid AS id`,
  );
  const businessId = operating.rows[0]?.id;
  if (businessId) {
    await requirePermission(client, {
      table,
      permissionCode,
      scopeType: "business",
      scopeId: businessId,
    });
  }
}


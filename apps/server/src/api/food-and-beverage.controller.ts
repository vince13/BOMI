import { randomUUID } from "node:crypto";
import { Body, Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  fbDispatchSchema,
  fbMenuProductSchema,
  fbMenuSchema,
  fbProductSchema,
  fbProductionSchema,
  fbRecipeLineSchema,
  fbReturnSchema,
  fbServiceLineSchema,
  fbServiceOrderSchema,
  fbSettlementSchema,
  fbWasteSchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { requirePermission } from "../modules/organisation/application/require-permission";
import {
  recordFoodProduction,
  settleFoodService,
} from "../modules/food-and-beverage/application/record-fb-operation";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { ApiException } from "./api-exception";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";

@ApiTags("food-and-beverage")
@ApiBearerAuth()
@Controller("api/v1/food-and-beverage")
@UseGuards(AuthGuard)
export class FoodAndBeverageController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Post("products")
  @HttpCode(201)
  async createProduct(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(fbProductSchema)) body: z.infer<typeof fbProductSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "fb_permission_grants",
        permissionCode: "food_and_beverage.manage_catalogue",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO fb_products (tenant_id, name, inventory_item_id, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1, $2::uuid, $3, $4::uuid, bomi.current_user_account_id())`,
        [body.name, body.inventoryItemId ?? null, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("recipe-lines")
  @HttpCode(201)
  async createRecipeLine(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(fbRecipeLineSchema)) body: z.infer<typeof fbRecipeLineSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "fb_permission_grants",
        permissionCode: "food_and_beverage.manage_catalogue",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO fb_recipe_lines (tenant_id, product_id, item_id, quantity, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::numeric, $4, $5::uuid, bomi.current_user_account_id())`,
        [body.productId, body.itemId, body.quantity, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("menus")
  @HttpCode(201)
  async createMenu(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(fbMenuSchema)) body: z.infer<typeof fbMenuSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "fb_permission_grants",
        permissionCode: "food_and_beverage.manage_catalogue",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO fb_menus (tenant_id, name, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1, $2, $3::uuid, bomi.current_user_account_id())`,
        [body.name, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("menu-products")
  @HttpCode(201)
  async addMenuProduct(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(fbMenuProductSchema)) body: z.infer<typeof fbMenuProductSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "fb_permission_grants",
        permissionCode: "food_and_beverage.manage_catalogue",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO fb_menu_products (tenant_id, menu_id, product_id, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4::uuid, bomi.current_user_account_id())`,
        [body.menuId, body.productId, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("service-orders")
  @HttpCode(201)
  async createServiceOrder(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(fbServiceOrderSchema)) body: z.infer<typeof fbServiceOrderSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "fb_permission_grants",
        permissionCode: "food_and_beverage.record_service",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO fb_service_orders (tenant_id, description, amount, currency_code, scope_type, scope_id, evidence_object_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1, $2::numeric, $3, $4, $5::uuid, $6::uuid, bomi.current_user_account_id())`,
        [
          body.description,
          body.amount,
          body.currencyCode,
          body.scopeType,
          body.scopeId,
          body.evidenceObjectId ?? null,
        ],
      );
    });
  }

  @Post("service-lines")
  @HttpCode(201)
  async createServiceLine(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(fbServiceLineSchema)) body: z.infer<typeof fbServiceLineSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "fb_permission_grants",
        permissionCode: "food_and_beverage.record_service",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO fb_service_lines (tenant_id, order_id, product_id, quantity, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::numeric, $4, $5::uuid, bomi.current_user_account_id())`,
        [body.orderId, body.productId, body.quantity, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("production")
  @HttpCode(201)
  async recordProduction(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(fbProductionSchema)) body: z.infer<typeof fbProductionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const result = await recordFoodProduction(client, body);
      if (!result.ok) throw foodRefusal(result.reason);
      return result;
    });
  }

  @Post("waste")
  @HttpCode(201)
  async recordWaste(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(fbWasteSchema)) body: z.infer<typeof fbWasteSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "fb_permission_grants",
        permissionCode: "food_and_beverage.record_waste",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const result = await client.query<{ id: string }>(
        `SELECT bomi.record_fb_waste($1, $2::uuid, $3::uuid, $4::uuid, $5::numeric, $6) AS id`,
        [body.scopeType, body.scopeId, body.itemId, body.locationId, body.quantity, body.reason],
      );
      return { ok: true, id: result.rows[0]?.id ?? "" };
    });
  }

  @Post("dispatches")
  @HttpCode(201)
  async createDispatch(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(fbDispatchSchema)) body: z.infer<typeof fbDispatchSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "fb_permission_grants",
        permissionCode: "food_and_beverage.record_dispatch",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO fb_dispatches (tenant_id, order_id, description, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4::uuid, bomi.current_user_account_id())`,
        [body.orderId, body.description, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("returns")
  @HttpCode(201)
  async createReturn(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(fbReturnSchema)) body: z.infer<typeof fbReturnSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "fb_permission_grants",
        permissionCode: "food_and_beverage.record_return",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO fb_returns (tenant_id, order_id, reason, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4::uuid, bomi.current_user_account_id())`,
        [body.orderId, body.reason, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("settlements")
  @HttpCode(201)
  async settleService(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(fbSettlementSchema)) body: z.infer<typeof fbSettlementSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const result = await settleFoodService(client, body);
      if (!result.ok) throw foodRefusal(result.reason);
      return result;
    });
  }
}

function foodRefusal(reason: string): ApiException {
  const permission = reason === "food_access_not_granted";
  return new ApiException(
    permission ? 403 : 400,
    reason,
    permission ? "Food operation refused." : "Request is not valid for the current records.",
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

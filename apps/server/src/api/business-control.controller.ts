import { randomUUID } from "node:crypto";
import { Body, Controller, HttpCode, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCreatedResponse, ApiTags } from "@nestjs/swagger";
import {
  assetSchema,
  financeInvoiceSchema,
  financeLedgerAccountSchema,
  financePaymentSchema,
  goodsReceiptSchema,
  inventoryCountSchema,
  inventoryItemSchema,
  inventoryItemUpdateSchema,
  inventoryLocationSchema,
  inventoryLocationUpdateSchema,
  postFinanceJournalSchema,
  procurementInvoiceMatchSchema,
  procurementOrderSchema,
  procurementRequisitionSchema,
  procurementSupplierSchema,
  procurementSupplierUpdateSchema,
  stockMovementSchema,
} from "@bomi/validation";
import { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import {
  requirePermission,
  type PermissionScopeType,
} from "../modules/organisation/application/require-permission";
import {
  postFinanceJournal,
  recordFinanceInvoice,
} from "../modules/finance/application/post-finance-journal";
import {
  recordGoodsReceipt,
  recordStockMovement,
} from "../modules/procurement/application/record-supply";
import {
  archiveProcurementSupplier,
  assertRequiredProcurementSupplierContact,
  normalizeSupplierContactInput,
  unarchiveProcurementSupplier,
  updateProcurementSupplier,
} from "../modules/procurement/application/manage-suppliers";
import {
  archiveInventoryItem,
  archiveInventoryLocation,
  unarchiveInventoryItem,
  unarchiveInventoryLocation,
  updateInventoryItem,
  updateInventoryLocation,
} from "../modules/inventory/application/manage-records";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { ApiException } from "./api-exception";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";

const zLocation = z.object({ locationId: z.string().uuid() }).strict();

@ApiTags("business-control")
@ApiBearerAuth()
@Controller("api/v1/business-control")
@UseGuards(AuthGuard)
export class BusinessControlController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Post("finance/ledger-accounts")
  @HttpCode(201)
  @ApiCreatedResponse({ description: "A ledger account was recorded." })
  async createLedgerAccount(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(financeLedgerAccountSchema))
    body: z.infer<typeof financeLedgerAccountSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "finance_permission_grants",
        permissionCode: "finance.manage_accounts",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO finance_ledger_accounts (tenant_id, code, name, account_type, scope_type, scope_id, status, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1, $2, $3, $4, $5::uuid, 'active', bomi.current_user_account_id())`,
        [body.code, body.name, body.accountType, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("finance/journals")
  @HttpCode(201)
  async postJournal(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(postFinanceJournalSchema))
    body: z.infer<typeof postFinanceJournalSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "finance_permission_grants",
        permissionCode: "finance.post",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const result = await postFinanceJournal(client, body);
      if (!result.ok) throw financeRefusal(result.reason);
      return result;
    });
  }

  @Post("finance/payments")
  @HttpCode(201)
  @ApiCreatedResponse({ description: "A payment was recorded. It does not post a journal." })
  async createPayment(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(financePaymentSchema)) body: z.infer<typeof financePaymentSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "finance_permission_grants",
        permissionCode: "finance.record_payment",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO finance_payments (tenant_id, amount, currency_code, description, invoice_id, scope_type, scope_id, evidence_object_id) VALUES (bomi.current_tenant_id(), $1::numeric, $2, $3, $4::uuid, $5, $6::uuid, $7::uuid)`,
        [
          body.amount,
          body.currencyCode,
          body.description,
          body.invoiceId ?? null,
          body.scopeType,
          body.scopeId,
          body.evidenceObjectId ?? null,
        ],
      );
    });
  }

  @Post("finance/invoices")
  @HttpCode(201)
  async createInvoice(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(financeInvoiceSchema)) body: z.infer<typeof financeInvoiceSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "finance_permission_grants",
        permissionCode: "finance.record_invoice",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const result = await recordFinanceInvoice(client, {
        ...body,
        evidenceObjectId: body.evidenceObjectId ?? undefined,
      });
      if (!result.ok) throw financeRefusal(result.reason);
      return result;
    });
  }

  @Post("procurement/suppliers")
  @HttpCode(201)
  async createSupplier(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(procurementSupplierSchema))
    body: z.infer<typeof procurementSupplierSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "procurement_permission_grants",
        permissionCode: "procurement.manage_suppliers",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const contact = normalizeSupplierContactInput(body);
      assertRequiredProcurementSupplierContact(contact);
      return insert(
        client,
        `INSERT INTO procurement_suppliers (
           tenant_id, name, address, phone, email, account_number, bank,
           scope_type, scope_id, owner_user_account_id
         ) VALUES (
           bomi.current_tenant_id(), $1, $2, $3, $4, $5, $6, $7, $8::uuid, bomi.current_user_account_id()
         )`,
        [
          body.name,
          contact.address,
          contact.phone,
          contact.email,
          contact.account_number,
          contact.bank,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Patch("procurement/suppliers/:id")
  async patchProcurementSupplier(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(procurementSupplierUpdateSchema))
    body: z.infer<typeof procurementSupplierUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const scope = await client.query<{ scope_type: string; scope_id: string }>(
        `SELECT scope_type, scope_id::text
           FROM procurement_suppliers
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [id],
      );
      const row = scope.rows[0];
      if (!row) throw new ApiException(404, "not_found", "Supplier was not found.");
      await requirePermission(client, {
        table: "procurement_permission_grants",
        permissionCode: "procurement.manage_suppliers",
        scopeType: row.scope_type as PermissionScopeType,
        scopeId: row.scope_id,
      });
      return updateProcurementSupplier(client, id, body);
    });
  }

  @Post("procurement/suppliers/:id/archive")
  @HttpCode(200)
  async archiveProcurementSupplierRoute(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => {
      const scope = await client.query<{ scope_type: string; scope_id: string }>(
        `SELECT scope_type, scope_id::text FROM procurement_suppliers
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [id],
      );
      const row = scope.rows[0];
      if (!row) throw new ApiException(404, "not_found", "Supplier was not found.");
      await requirePermission(client, {
        table: "procurement_permission_grants",
        permissionCode: "procurement.manage_suppliers",
        scopeType: row.scope_type as PermissionScopeType,
        scopeId: row.scope_id,
      });
      return archiveProcurementSupplier(client, id);
    });
  }

  @Post("procurement/suppliers/:id/unarchive")
  @HttpCode(200)
  async unarchiveProcurementSupplierRoute(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => {
      const scope = await client.query<{ scope_type: string; scope_id: string }>(
        `SELECT scope_type, scope_id::text FROM procurement_suppliers
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [id],
      );
      const row = scope.rows[0];
      if (!row) throw new ApiException(404, "not_found", "Supplier was not found.");
      await requirePermission(client, {
        table: "procurement_permission_grants",
        permissionCode: "procurement.manage_suppliers",
        scopeType: row.scope_type as PermissionScopeType,
        scopeId: row.scope_id,
      });
      return unarchiveProcurementSupplier(client, id);
    });
  }

  @Post("procurement/requisitions")
  @HttpCode(201)
  async createRequisition(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(procurementRequisitionSchema))
    body: z.infer<typeof procurementRequisitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "procurement_permission_grants",
        permissionCode: "procurement.request",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO procurement_requisitions (tenant_id, item_id, quantity, description, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2::numeric, $3, $4, $5::uuid, bomi.current_user_account_id())`,
        [body.itemId, body.quantity, body.description, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("procurement/orders")
  @HttpCode(201)
  async createOrder(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(procurementOrderSchema))
    body: z.infer<typeof procurementOrderSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "procurement_permission_grants",
        permissionCode: "procurement.order",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO procurement_orders (tenant_id, requisition_id, supplier_id, item_id, quantity, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4::numeric, $5, $6::uuid, bomi.current_user_account_id())`,
        [
          body.requisitionId,
          body.supplierId,
          body.itemId,
          body.quantity,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Post("procurement/invoice-matches")
  @HttpCode(201)
  @ApiCreatedResponse({
    description: "Links one goods receipt to one invoice. Does not create payment or journal.",
  })
  async createInvoiceMatch(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(procurementInvoiceMatchSchema))
    body: z.infer<typeof procurementInvoiceMatchSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "procurement_permission_grants",
        permissionCode: "procurement.match_invoice",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO procurement_invoice_matches (tenant_id, receipt_id, invoice_id, scope_type, scope_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4::uuid)`,
        [body.receiptId, body.invoiceId, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("procurement/goods-receipts")
  @HttpCode(201)
  async goodsReceipt(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(goodsReceiptSchema)) body: z.infer<typeof goodsReceiptSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const result = await recordGoodsReceipt(client, body);
      if (!result.ok) throw supplyRefusal(result.reason);
      return result;
    });
  }

  @Post("procurement/orders/:id/receipt")
  @HttpCode(201)
  async orderReceipt(
    @Req() request: RequestLike,
    @Param("id") orderId: string,
    @Body(new ZodValidationPipe(zLocation)) location: { locationId: string },
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const result = await recordGoodsReceipt(client, { orderId, locationId: location.locationId });
      if (!result.ok) throw supplyRefusal(result.reason);
      return result;
    });
  }

  @Post("inventory/items")
  @HttpCode(201)
  async createInventoryItem(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(inventoryItemSchema)) body: z.infer<typeof inventoryItemSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "inventory_permission_grants",
        permissionCode: "inventory.manage",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO inventory_items (tenant_id, name, sku, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1, $2, $3, $4::uuid, bomi.current_user_account_id())`,
        [body.name, body.sku ?? null, body.scopeType, body.scopeId],
      );
    });
  }

  @Patch("inventory/items/:id")
  async patchInventoryItem(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(inventoryItemUpdateSchema)) body: z.infer<typeof inventoryItemUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const scope = await client.query<{ scope_type: string; scope_id: string }>(
        `SELECT scope_type, scope_id::text FROM inventory_items
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [id],
      );
      const row = scope.rows[0];
      if (!row) throw new ApiException(404, "not_found", "Stock item was not found.");
      await requirePermission(client, {
        table: "inventory_permission_grants",
        permissionCode: "inventory.manage",
        scopeType: row.scope_type as PermissionScopeType,
        scopeId: row.scope_id,
      });
      return updateInventoryItem(client, id, body);
    });
  }

  @Post("inventory/items/:id/archive")
  @HttpCode(200)
  async archiveInventoryItemRoute(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => {
      const scope = await client.query<{ scope_type: string; scope_id: string }>(
        `SELECT scope_type, scope_id::text FROM inventory_items
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [id],
      );
      const row = scope.rows[0];
      if (!row) throw new ApiException(404, "not_found", "Stock item was not found.");
      await requirePermission(client, {
        table: "inventory_permission_grants",
        permissionCode: "inventory.manage",
        scopeType: row.scope_type as PermissionScopeType,
        scopeId: row.scope_id,
      });
      return archiveInventoryItem(client, id);
    });
  }

  @Post("inventory/items/:id/unarchive")
  @HttpCode(200)
  async unarchiveInventoryItemRoute(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => {
      const scope = await client.query<{ scope_type: string; scope_id: string }>(
        `SELECT scope_type, scope_id::text FROM inventory_items
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [id],
      );
      const row = scope.rows[0];
      if (!row) throw new ApiException(404, "not_found", "Stock item was not found.");
      await requirePermission(client, {
        table: "inventory_permission_grants",
        permissionCode: "inventory.manage",
        scopeType: row.scope_type as PermissionScopeType,
        scopeId: row.scope_id,
      });
      return unarchiveInventoryItem(client, id);
    });
  }

  @Post("inventory/locations")
  @HttpCode(201)
  async createInventoryLocation(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(inventoryLocationSchema))
    body: z.infer<typeof inventoryLocationSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "inventory_permission_grants",
        permissionCode: "inventory.manage",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO inventory_locations (tenant_id, name, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1, $2, $3::uuid, bomi.current_user_account_id())`,
        [body.name, body.scopeType, body.scopeId],
      );
    });
  }

  @Patch("inventory/locations/:id")
  async patchInventoryLocation(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(inventoryLocationUpdateSchema))
    body: z.infer<typeof inventoryLocationUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const scope = await client.query<{ scope_type: string; scope_id: string }>(
        `SELECT scope_type, scope_id::text FROM inventory_locations
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [id],
      );
      const row = scope.rows[0];
      if (!row) throw new ApiException(404, "not_found", "Stock location was not found.");
      await requirePermission(client, {
        table: "inventory_permission_grants",
        permissionCode: "inventory.manage",
        scopeType: row.scope_type as PermissionScopeType,
        scopeId: row.scope_id,
      });
      return updateInventoryLocation(client, id, body);
    });
  }

  @Post("inventory/locations/:id/archive")
  @HttpCode(200)
  async archiveInventoryLocationRoute(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => {
      const scope = await client.query<{ scope_type: string; scope_id: string }>(
        `SELECT scope_type, scope_id::text FROM inventory_locations
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [id],
      );
      const row = scope.rows[0];
      if (!row) throw new ApiException(404, "not_found", "Stock location was not found.");
      await requirePermission(client, {
        table: "inventory_permission_grants",
        permissionCode: "inventory.manage",
        scopeType: row.scope_type as PermissionScopeType,
        scopeId: row.scope_id,
      });
      return archiveInventoryLocation(client, id);
    });
  }

  @Post("inventory/locations/:id/unarchive")
  @HttpCode(200)
  async unarchiveInventoryLocationRoute(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => {
      const scope = await client.query<{ scope_type: string; scope_id: string }>(
        `SELECT scope_type, scope_id::text FROM inventory_locations
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [id],
      );
      const row = scope.rows[0];
      if (!row) throw new ApiException(404, "not_found", "Stock location was not found.");
      await requirePermission(client, {
        table: "inventory_permission_grants",
        permissionCode: "inventory.manage",
        scopeType: row.scope_type as PermissionScopeType,
        scopeId: row.scope_id,
      });
      return unarchiveInventoryLocation(client, id);
    });
  }

  @Post("inventory/counts")
  @HttpCode(201)
  @ApiCreatedResponse({
    description:
      "Records a counted quantity beside on-hand at count time. Does not insert a movement.",
  })
  async createInventoryCount(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(inventoryCountSchema)) body: z.infer<typeof inventoryCountSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "inventory_permission_grants",
        permissionCode: "inventory.count",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO inventory_counts (tenant_id, item_id, location_id, counted_quantity, on_hand_quantity, reason, scope_type, scope_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::numeric, 0, $4, $5, $6::uuid)`,
        [
          body.itemId,
          body.locationId,
          body.countedQuantity,
          body.reason,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Post("inventory/stock-movements")
  @HttpCode(201)
  async stockMovement(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(stockMovementSchema)) body: z.infer<typeof stockMovementSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const permissionCode = body.kind === "adjustment" ? "inventory.adjust" : "inventory.move";
      await requirePermission(client, {
        table: "inventory_permission_grants",
        permissionCode,
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const result = await recordStockMovement(client, {
        ...body,
        sourceLocationId: body.sourceLocationId ?? undefined,
        destinationLocationId: body.destinationLocationId ?? undefined,
      });
      if (!result.ok) throw supplyRefusal(result.reason);
      return result;
    });
  }

  @Post("assets")
  @HttpCode(201)
  async registerAsset(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(assetSchema)) body: z.infer<typeof assetSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "asset_permission_grants",
        permissionCode: "asset.register",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO assets (tenant_id, name, asset_owner_user_account_id, cost_journal_id, evidence_object_id, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1, bomi.current_user_account_id(), $2::uuid, $3::uuid, $4, $5::uuid, bomi.current_user_account_id())`,
        [
          body.name,
          body.costJournalId ?? null,
          body.evidenceObjectId ?? null,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }
}

function financeRefusal(
  reason: "finance_access_not_granted" | "finance_journal_unbalanced",
): ApiException {
  if (reason === "finance_journal_unbalanced")
    return new ApiException(400, reason, "Finance journal must balance.");
  return new ApiException(403, reason, "Finance operation refused.");
}

function supplyRefusal(reason: string): ApiException {
  const permission = reason === "supply_access_not_granted";
  return new ApiException(
    permission ? 403 : 400,
    reason,
    permission
      ? "Procurement or inventory operation refused."
      : "Request is not valid for the current records.",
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

export type { PermissionScopeType };

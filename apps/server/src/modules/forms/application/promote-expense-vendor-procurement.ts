import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type { PermissionScopeType } from "../../organisation/application/require-permission";
import { requirePermission } from "../../organisation/application/require-permission";

export type PromoteExpenseVendorInput = {
  scopeType: PermissionScopeType;
  scopeId: string;
  confirm: true;
};

export type PromoteExpenseVendorResult = {
  expenseVendorId: string;
  procurementSupplierId: string;
  scopeType: string;
  scopeId: string;
  alreadyLinked: boolean;
  supplierName: string;
};

export async function promoteExpenseVendorToProcurementSupplier(
  client: SessionQueryClient,
  vendorId: string,
  input: PromoteExpenseVendorInput,
): Promise<PromoteExpenseVendorResult> {
  if (input.scopeType === "tenant" || !input.scopeId) {
    throw new ApiException(400, "form_validation", "Choose a business or location scope for the supplier.");
  }

  await requirePermission(client, {
    table: "procurement_permission_grants",
    permissionCode: "procurement.manage_suppliers",
    scopeType: input.scopeType,
    scopeId: input.scopeId,
  });

  const locked = await client.query<{
    id: string;
    name: string;
    status: string;
    address: string | null;
    phone: string | null;
    account_number: string | null;
    bank: string | null;
    linked_procurement_supplier_id: string | null;
    promoted_procurement_scope_type: string | null;
    promoted_procurement_scope_id: string | null;
  }>(
    `SELECT id, name, status, address, phone, account_number, bank,
            linked_procurement_supplier_id,
            promoted_procurement_scope_type, promoted_procurement_scope_id
       FROM expense_vendors
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()
      FOR UPDATE`,
    [vendorId],
  );
  const vendor = locked.rows[0];
  if (!vendor) {
    throw new ApiException(404, "expense_vendor_not_found", "Vendor was not found.");
  }

  if (vendor.linked_procurement_supplier_id) {
    const existing = await loadLinkedSupplier(client, vendor.linked_procurement_supplier_id);
    return {
      expenseVendorId: vendor.id,
      procurementSupplierId: vendor.linked_procurement_supplier_id,
      scopeType: existing.scope_type,
      scopeId: existing.scope_id,
      alreadyLinked: true,
      supplierName: existing.name,
    };
  }

  if (vendor.status !== "active") {
    throw new ApiException(
      409,
      "expense_vendor_not_active",
      "Only active vendors can be promoted to procurement suppliers.",
    );
  }

  const name = vendor.name.trim();
  if (!name) {
    throw new ApiException(400, "form_validation", "Vendor name is required for promotion.");
  }

  const promotionContact = {
    address: vendor.address?.trim() || null,
    phone: vendor.phone?.trim() || null,
    account_number: vendor.account_number?.trim() || null,
    bank: vendor.bank?.trim() || null,
  };
  const missing: string[] = [];
  if (!promotionContact.address) missing.push("address");
  if (!promotionContact.phone) missing.push("phone");
  if (!promotionContact.account_number) missing.push("account number");
  if (!promotionContact.bank) missing.push("bank");
  if (missing.length > 0) {
    throw new ApiException(
      409,
      "expense_vendor_incomplete_for_procurement",
      `Add ${missing.join(", ")} on the expense vendor before registering as a procurement supplier. Email is optional on procurement only.`,
    );
  }

  await client.query("BEGIN");
  try {
    await client.query(
      `SELECT pg_catalog.set_config('bomi.expense_vendor_promotion_link', 'open', true)`,
    );
    let supplierId: string;
    try {
      const address = promotionContact.address;
      const phone = promotionContact.phone;
      const accountNumber = promotionContact.account_number;
      const bank = promotionContact.bank;
      const inserted = await client.query<{ id: string; name: string }>(
        `INSERT INTO procurement_suppliers (
           tenant_id, name, address, phone, email, account_number, bank,
           scope_type, scope_id, owner_user_account_id
         ) VALUES (
           bomi.current_tenant_id(), $1, $2, $3, NULL, $4, $5, $6, $7::uuid, bomi.current_user_account_id()
         )
         RETURNING id, name`,
        [name, address, phone, accountNumber, bank, input.scopeType, input.scopeId],
      );
      const row = inserted.rows[0];
      if (!row?.id) {
        throw new ApiException(503, "procurement_supplier_create_failed", "Supplier was not created.");
      }
      supplierId = row.id;
    } catch (cause) {
      if (isUniqueSupplierNameViolation(cause)) {
        throw new ApiException(
          409,
          "procurement_supplier_name_conflict",
          "A procurement supplier with this name already exists at the selected scope. Register a different trading name on the vendor or choose another scope.",
        );
      }
      throw cause;
    }

    const linked = await client.query<{ linked_procurement_supplier_id: string }>(
      `UPDATE expense_vendors
          SET linked_procurement_supplier_id = $2::uuid,
              promoted_procurement_scope_type = $3,
              promoted_procurement_scope_id = $4::uuid,
              updated_at = now()
        WHERE id = $1::uuid
          AND tenant_id = bomi.current_tenant_id()
          AND linked_procurement_supplier_id IS NULL
        RETURNING linked_procurement_supplier_id`,
      [vendorId, supplierId, input.scopeType, input.scopeId],
    );

    if (!linked.rows[0]?.linked_procurement_supplier_id) {
      throw new ApiException(
        409,
        "expense_vendor_already_linked",
        "This vendor is already linked to a procurement supplier.",
      );
    }

    await client.query("COMMIT");
    return {
      expenseVendorId: vendor.id,
      procurementSupplierId: supplierId,
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      alreadyLinked: false,
      supplierName: name,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function loadLinkedSupplier(
  client: SessionQueryClient,
  supplierId: string,
): Promise<{ name: string; scope_type: string; scope_id: string }> {
  const row = await client.query<{ name: string; scope_type: string; scope_id: string }>(
    `SELECT name, scope_type, scope_id
       FROM procurement_suppliers
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [supplierId],
  );
  const supplier = row.rows[0];
  if (!supplier) {
    throw new ApiException(
      409,
      "linked_procurement_supplier_missing",
      "Linked procurement supplier is no longer visible in this tenant.",
    );
  }
  return supplier;
}

function isUniqueSupplierNameViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  return (error as { code?: string }).code === "23505";
}
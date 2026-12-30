import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

const PROCUREMENT_SUPPLIER_REGISTER_GUC = "bomi.procurement_supplier_register";

async function withProcurementSupplierRegisterMutation<T>(
  client: SessionQueryClient,
  run: () => Promise<T>,
): Promise<T> {
  await client.query(`SELECT set_config($1, 'open', true)`, [PROCUREMENT_SUPPLIER_REGISTER_GUC]);
  try {
    return await run();
  } finally {
    try {
      await client.query(`SELECT set_config($1, '', true)`, [PROCUREMENT_SUPPLIER_REGISTER_GUC]);
    } catch {
      // Transaction may already be aborted; rollback clears the GUC.
    }
  }
}

export type ProcurementSupplierContactInput = {
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  accountNumber?: string | null;
  bank?: string | null;
};

export type NormalizedSupplierContact = {
  address: string | null;
  phone: string | null;
  email: string | null;
  account_number: string | null;
  bank: string | null;
};

export function normalizeSupplierContactInput(input: ProcurementSupplierContactInput): NormalizedSupplierContact {
  const trim = (value: string | null | undefined) => {
    if (value === undefined || value === null) return null;
    const t = value.trim();
    return t.length > 0 ? t : null;
  };
  const email = trim(input.email);
  return {
    address: trim(input.address),
    phone: trim(input.phone),
    email: email ? email.toLowerCase() : null,
    account_number: trim(input.accountNumber),
    bank: trim(input.bank),
  };
}

export function assertRequiredProcurementSupplierContact(contact: NormalizedSupplierContact): void {
  const missing: string[] = [];
  if (!contact.address) missing.push("address");
  if (!contact.phone) missing.push("phone");
  if (!contact.account_number) missing.push("account number");
  if (!contact.bank) missing.push("bank");
  if (missing.length === 0) return;
  throw new ApiException(
    400,
    "validation_failed",
    `Required supplier details missing: ${missing.join(", ")}. Email is optional.`,
  );
}

async function loadSupplierScope(client: SessionQueryClient, supplierId: string) {
  const row = await client.query<{
    scope_type: string;
    scope_id: string;
    archived_at: string | null;
  }>(
    `SELECT scope_type, scope_id::text, archived_at::text
       FROM procurement_suppliers
      WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [supplierId],
  );
  if (row.rowCount === 0) {
    throw new ApiException(404, "not_found", "Supplier was not found.");
  }
  return row.rows[0]!;
}

export async function archiveProcurementSupplier(client: SessionQueryClient, supplierId: string) {
  const current = await loadSupplierScope(client, supplierId);
  if (current.archived_at) return { id: supplierId, archived: true, replayed: true };
  await withProcurementSupplierRegisterMutation(client, () =>
    client.query(
      `UPDATE procurement_suppliers
          SET archived_at = now(), archived_by = bomi.current_user_account_id()
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid AND archived_at IS NULL`,
      [supplierId],
    ),
  );
  return { id: supplierId, archived: true };
}

export async function unarchiveProcurementSupplier(client: SessionQueryClient, supplierId: string) {
  const current = await loadSupplierScope(client, supplierId);
  if (!current.archived_at) return { id: supplierId, archived: false, replayed: true };
  try {
    await withProcurementSupplierRegisterMutation(client, () =>
      client.query(
        `UPDATE procurement_suppliers
            SET archived_at = NULL, archived_by = NULL
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid AND archived_at IS NOT NULL`,
        [supplierId],
      ),
    );
  } catch (error: unknown) {
    const code = (error as { code?: string }).code;
    if (code === "23505") {
      throw new ApiException(
        409,
        "procurement_supplier_name_conflict",
        "An active supplier already uses this name at this scope. Rename or archive the other supplier first.",
      );
    }
    throw error;
  }
  return { id: supplierId, archived: false };
}

export async function updateProcurementSupplier(
  client: SessionQueryClient,
  supplierId: string,
  patch: { name?: string } & ProcurementSupplierContactInput,
) {
  const scoped = await loadSupplierScope(client, supplierId);
  if (scoped.archived_at) {
    throw new ApiException(400, "validation_failed", "Restore the supplier from archive before editing.");
  }

  const sets: string[] = [];
  const values: unknown[] = [supplierId];
  let idx = 2;

  if (patch.name !== undefined) {
    sets.push(`name = $${idx}`);
    values.push(patch.name.trim());
    idx += 1;
  }
  const contact = normalizeSupplierContactInput(patch);
  if (patch.address !== undefined) {
    sets.push(`address = $${idx}`);
    values.push(contact.address);
    idx += 1;
  }
  if (patch.phone !== undefined) {
    sets.push(`phone = $${idx}`);
    values.push(contact.phone);
    idx += 1;
  }
  if (patch.email !== undefined) {
    sets.push(`email = $${idx}`);
    values.push(contact.email);
    idx += 1;
  }
  if (patch.accountNumber !== undefined) {
    sets.push(`account_number = $${idx}`);
    values.push(contact.account_number);
    idx += 1;
  }
  if (patch.bank !== undefined) {
    sets.push(`bank = $${idx}`);
    values.push(contact.bank);
    idx += 1;
  }

  if (sets.length === 0) {
    throw new ApiException(400, "validation_failed", "No fields to update.");
  }

  const current = await client.query<NormalizedSupplierContact>(
    `SELECT address, phone, email, account_number, bank
       FROM procurement_suppliers
      WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [supplierId],
  );
  const row = current.rows[0];
  if (!row) {
    throw new ApiException(404, "not_found", "Supplier was not found.");
  }

  const merged: NormalizedSupplierContact = {
    address: patch.address !== undefined ? contact.address : row.address,
    phone: patch.phone !== undefined ? contact.phone : row.phone,
    email: patch.email !== undefined ? contact.email : row.email,
    account_number: patch.accountNumber !== undefined ? contact.account_number : row.account_number,
    bank: patch.bank !== undefined ? contact.bank : row.bank,
  };
  if (
    patch.address === "" ||
    patch.phone === "" ||
    patch.accountNumber === "" ||
    patch.bank === ""
  ) {
    throw new ApiException(
      400,
      "validation_failed",
      "Phone, address, account number, and bank cannot be cleared. Email is optional.",
    );
  }
  assertRequiredProcurementSupplierContact(merged);

  try {
    const result = await withProcurementSupplierRegisterMutation(client, () =>
      client.query<{ id: string }>(
        `UPDATE procurement_suppliers
            SET ${sets.join(", ")}
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid
          RETURNING id`,
        values,
      ),
    );
    if (!result.rows[0]?.id) {
      throw new ApiException(404, "not_found", "Supplier was not found.");
    }
    return { id: supplierId };
  } catch (error: unknown) {
    const code = (error as { code?: string }).code;
    if (code === "23505") {
      throw new ApiException(
        409,
        "procurement_supplier_name_conflict",
        "A supplier with this name already exists at this scope.",
      );
    }
    if (code === "23514") {
      throw new ApiException(400, "validation_failed", "Contact or payment details are not valid.");
    }
    throw error;
  }
}
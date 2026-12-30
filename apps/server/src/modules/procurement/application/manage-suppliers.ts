import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export type ProcurementSupplierContactInput = {
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  accountNumber?: string | null;
  bank?: string | null;
};

export function normalizeSupplierContactInput(input: ProcurementSupplierContactInput): {
  address: string | null;
  phone: string | null;
  email: string | null;
  account_number: string | null;
  bank: string | null;
} {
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

export async function updateProcurementSupplier(
  client: SessionQueryClient,
  supplierId: string,
  patch: { name?: string } & ProcurementSupplierContactInput,
) {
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

  try {
    const result = await client.query<{ id: string }>(
      `UPDATE procurement_suppliers
          SET ${sets.join(", ")}
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid
        RETURNING id`,
      values,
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
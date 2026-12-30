import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";

const INVENTORY_REGISTER_GUC = "bomi.inventory_register";

async function withInventoryRegisterMutation<T>(
  client: SessionQueryClient,
  run: () => Promise<T>,
): Promise<T> {
  await client.query(`SELECT set_config($1, 'open', true)`, [INVENTORY_REGISTER_GUC]);
  try {
    return await run();
  } finally {
    try {
      await client.query(`SELECT set_config($1, '', true)`, [INVENTORY_REGISTER_GUC]);
    } catch {
      // Transaction may already be aborted; rollback clears the GUC.
    }
  }
}

async function loadItemScope(client: SessionQueryClient, itemId: string) {
  const row = await client.query<{
    id: string;
    scope_type: string;
    scope_id: string;
    archived_at: string | null;
  }>(
    `SELECT id::text, scope_type, scope_id::text, archived_at::text
       FROM inventory_items
      WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [itemId],
  );
  if (row.rowCount === 0) {
    throw new ApiException(404, "not_found", "Stock item was not found.");
  }
  return row.rows[0]!;
}

async function loadLocationScope(client: SessionQueryClient, locationId: string) {
  const row = await client.query<{
    id: string;
    scope_type: string;
    scope_id: string;
    archived_at: string | null;
  }>(
    `SELECT id::text, scope_type, scope_id::text, archived_at::text
       FROM inventory_locations
      WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [locationId],
  );
  if (row.rowCount === 0) {
    throw new ApiException(404, "not_found", "Stock location was not found.");
  }
  return row.rows[0]!;
}

export async function updateInventoryItem(
  client: SessionQueryClient,
  itemId: string,
  patch: { name?: string; sku?: string | null },
) {
  const current = await loadItemScope(client, itemId);
  if (current.archived_at) {
    throw new ApiException(400, "validation_failed", "Restore the item from archive before editing.");
  }
  const sets: string[] = [];
  const params: unknown[] = [itemId];
  if (patch.name !== undefined) {
    params.push(patch.name);
    sets.push(`name = $${params.length}`);
  }
  if (patch.sku !== undefined) {
    params.push(patch.sku);
    sets.push(`sku = $${params.length}`);
  }
  if (sets.length === 0) {
    throw new ApiException(400, "validation_failed", "No fields to update.");
  }
  try {
    await withInventoryRegisterMutation(client, () =>
      client.query(
        `UPDATE inventory_items SET ${sets.join(", ")}
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        params,
      ),
    );
  } catch (error: unknown) {
    const code = (error as { code?: string }).code;
    if (code === "23505") {
      throw new ApiException(409, "duplicate_name", "An active item already uses this name or SKU at this scope.");
    }
    throw error;
  }
  return { id: itemId, updated: true };
}

export async function archiveInventoryItem(client: SessionQueryClient, itemId: string) {
  const current = await loadItemScope(client, itemId);
  if (current.archived_at) return { id: itemId, archived: true, replayed: true };
  await withInventoryRegisterMutation(client, () =>
    client.query(
      `UPDATE inventory_items
          SET archived_at = now(), archived_by = bomi.current_user_account_id()
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid AND archived_at IS NULL`,
      [itemId],
    ),
  );
  return { id: itemId, archived: true };
}

export async function unarchiveInventoryItem(client: SessionQueryClient, itemId: string) {
  const current = await loadItemScope(client, itemId);
  if (!current.archived_at) return { id: itemId, archived: false, replayed: true };
  try {
    await withInventoryRegisterMutation(client, () =>
      client.query(
        `UPDATE inventory_items
            SET archived_at = NULL, archived_by = NULL
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid AND archived_at IS NOT NULL`,
        [itemId],
      ),
    );
  } catch (error: unknown) {
    const code = (error as { code?: string }).code;
    if (code === "23505") {
      throw new ApiException(
        409,
        "duplicate_name",
        "Another active item already uses this name or SKU. Rename before restoring.",
      );
    }
    throw error;
  }
  return { id: itemId, archived: false };
}

export async function updateInventoryLocation(
  client: SessionQueryClient,
  locationId: string,
  patch: { name?: string },
) {
  const current = await loadLocationScope(client, locationId);
  if (current.archived_at) {
    throw new ApiException(400, "validation_failed", "Restore the location from archive before editing.");
  }
  if (patch.name === undefined) {
    throw new ApiException(400, "validation_failed", "No fields to update.");
  }
  try {
    await withInventoryRegisterMutation(client, () =>
      client.query(
        `UPDATE inventory_locations SET name = $2
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [locationId, patch.name],
      ),
    );
  } catch (error: unknown) {
    const code = (error as { code?: string }).code;
    if (code === "23505") {
      throw new ApiException(409, "duplicate_name", "An active location already uses this name at this scope.");
    }
    throw error;
  }
  return { id: locationId, updated: true };
}

export async function archiveInventoryLocation(client: SessionQueryClient, locationId: string) {
  const current = await loadLocationScope(client, locationId);
  if (current.archived_at) return { id: locationId, archived: true, replayed: true };
  await withInventoryRegisterMutation(client, () =>
    client.query(
      `UPDATE inventory_locations
          SET archived_at = now(), archived_by = bomi.current_user_account_id()
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid AND archived_at IS NULL`,
      [locationId],
    ),
  );
  return { id: locationId, archived: true };
}

export async function unarchiveInventoryLocation(client: SessionQueryClient, locationId: string) {
  const current = await loadLocationScope(client, locationId);
  if (!current.archived_at) return { id: locationId, archived: false, replayed: true };
  try {
    await withInventoryRegisterMutation(client, () =>
      client.query(
        `UPDATE inventory_locations
            SET archived_at = NULL, archived_by = NULL
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid AND archived_at IS NOT NULL`,
        [locationId],
      ),
    );
  } catch (error: unknown) {
    const code = (error as { code?: string }).code;
    if (code === "23505") {
      throw new ApiException(
        409,
        "duplicate_name",
        "Another active location already uses this name. Rename before restoring.",
      );
    }
    throw error;
  }
  return { id: locationId, archived: false };
}
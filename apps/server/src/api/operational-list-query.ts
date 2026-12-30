import { z } from "zod";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";

const scopePairRefine = {
  message: "scope pair required" as const,
  check: (value: { scopeType?: string; scopeId?: string }) =>
    (value.scopeType === undefined) === (value.scopeId === undefined),
};

const operationalListQueryBase = z
  .object({
    scopeType: z.enum(["legal_entity", "business", "brand", "branch", "location"]).optional(),
    scopeId: z.string().uuid().optional(),
    q: z.string().trim().min(1).max(200).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(100),
    offset: z.coerce.number().int().min(0).default(0),
    archived: z.enum(["true", "false", "1", "0"]).optional(),
  })
  .strict();

export const operationalListQuerySchema = operationalListQueryBase.refine(
  scopePairRefine.check,
  scopePairRefine,
);

export type OperationalListQuery = z.infer<typeof operationalListQuerySchema>;

export const purchaseOrderLinesQuerySchema = operationalListQueryBase
  .extend({ purchaseOrderId: z.string().uuid().optional() })
  .strict()
  .refine(scopePairRefine.check, scopePairRefine);

export type PurchaseOrderLinesQuery = z.infer<typeof purchaseOrderLinesQuerySchema>;

export function archivedOnly(query: OperationalListQuery): boolean {
  return query.archived === "true" || query.archived === "1";
}

export function archiveVisibilitySql(
  query: OperationalListQuery,
  tableAlias: string,
): string {
  return archivedOnly(query)
    ? ` AND ${tableAlias}.archived_at IS NOT NULL`
    : ` AND ${tableAlias}.archived_at IS NULL`;
}

export function scopeSql(
  query: OperationalListQuery,
  params: unknown[],
  typeColumn: string,
  idColumn: string,
  operatingBusinessId?: string | null,
): string {
  const scopeType = query.scopeType ?? (operatingBusinessId ? "business" : undefined);
  const scopeId = query.scopeId ?? operatingBusinessId ?? undefined;
  if (!scopeType || !scopeId) return "";
  params.push(scopeType, scopeId);
  return ` AND ${typeColumn} = $${params.length - 1} AND ${idColumn} = $${params.length}::uuid`;
}

export async function readOperatingBusinessIdForLists(
  client: SessionQueryClient,
): Promise<string | null> {
  const result = await client.query<{ id: string | null }>(
    `SELECT NULLIF(btrim(current_setting('bomi.operating_business_id', true)), '')::uuid AS id`,
  );
  return result.rows[0]?.id ?? null;
}

/** Safe ILIKE search across allow-listed text columns on one table alias. */
export function searchSql(
  query: OperationalListQuery,
  params: unknown[],
  tableAlias: string,
  columns: readonly string[],
): string {
  if (!query.q || columns.length === 0) return "";
  const pattern = `%${query.q.replace(/[%_\\]/g, "\\$&")}%`;
  params.push(pattern);
  const idx = params.length;
  const parts = columns.map((col) => `${tableAlias}.${col} ILIKE $${idx} ESCAPE '\\'`);
  return ` AND (${parts.join(" OR ")})`;
}
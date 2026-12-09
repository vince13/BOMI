import { z } from "zod";

export const operationalListQuerySchema = z
  .object({
    scopeType: z.enum(["legal_entity", "business", "brand", "branch", "location"]).optional(),
    scopeId: z.string().uuid().optional(),
    q: z.string().trim().min(1).max(200).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(100),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict()
  .refine((value) => (value.scopeType === undefined) === (value.scopeId === undefined), {
    message: "scope pair required",
  });

export type OperationalListQuery = z.infer<typeof operationalListQuerySchema>;

export function scopeSql(
  query: OperationalListQuery,
  params: unknown[],
  typeColumn: string,
  idColumn: string,
): string {
  if (!query.scopeType || !query.scopeId) return "";
  params.push(query.scopeType, query.scopeId);
  return ` AND ${typeColumn} = $${params.length - 1} AND ${idColumn} = $${params.length}::uuid`;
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
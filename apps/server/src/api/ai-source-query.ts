import { z } from "zod";
import { AI_ANALYSIS_SOURCE_MODULES } from "@bomi/validation";

export const aiAnalysisNodeScopeTypeSchema = z.enum([
  "legal_entity",
  "business",
  "brand",
  "branch",
  "location",
]);

export const aiSourceTypesQuerySchema = z
  .object({
    scopeType: aiAnalysisNodeScopeTypeSchema,
    scopeId: z.string().uuid(),
  })
  .strict();

export const aiSourceRecordsQuerySchema = z
  .object({
    scopeType: aiAnalysisNodeScopeTypeSchema,
    scopeId: z.string().uuid(),
    sourceModule: z.enum(AI_ANALYSIS_SOURCE_MODULES),
    sourceKind: z.string().trim().min(1).max(100),
    q: z.string().trim().min(1).max(200).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(25),
  })
  .strict();

export type AiAnalysisNodeScopeType = z.infer<typeof aiAnalysisNodeScopeTypeSchema>;
export type AiSourceTypesQuery = z.infer<typeof aiSourceTypesQuerySchema>;
export type AiSourceRecordsQuery = z.infer<typeof aiSourceRecordsQuerySchema>;

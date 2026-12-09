import { z } from "zod";

const uuid = z.string().uuid();
const nodeType = z.enum(["legal_entity", "business", "brand", "branch", "location"]);
const name = z.string().trim().min(1).max(200);
const scope = { scopeType: nodeType, scopeId: uuid };

const sourceModule = z.enum([
  "finance",
  "procurement",
  "inventory",
  "asset",
  "food_and_beverage",
  "workforce",
  "workflow",
  "evidence",
  "audit",
  "reporting",
  "hospitality",
  "construction",
]);

export const aiModelVersionSchema = z
  .object({
    providerLabel: name,
    versionLabel: name,
    ...scope,
  })
  .strict();

export const aiPromptVersionSchema = z
  .object({
    modelVersionId: uuid,
    promptText: z.string().trim().min(1).max(20_000),
    ...scope,
  })
  .strict();

export const aiAnalysisSourceSchema = z
  .object({
    sourceModule,
    sourceKind: name,
    sourceId: uuid,
  })
  .strict();

export const aiAnalysisSchema = z
  .object({
    analysisKind: z.enum(["explanation", "anomaly", "risk", "forecast", "recommendation"]),
    modelVersionId: uuid,
    promptVersionId: uuid,
    assumptions: z.string().trim().min(1).max(10_000),
    uncertainty: z.string().trim().min(1).max(10_000),
    interpretation: z.string().trim().min(1).max(20_000),
    sources: z.array(aiAnalysisSourceSchema).min(1),
    ...scope,
  })
  .strict();

/** PWA form: one cited source; controller maps to `sources: [ … ]`. */
export const aiAnalysisFormSchema = z
  .object({
    analysisKind: z.enum(["explanation", "anomaly", "risk", "forecast", "recommendation"]),
    modelVersionId: uuid,
    promptVersionId: uuid,
    assumptions: z.string().trim().min(1).max(10_000),
    uncertainty: z.string().trim().min(1).max(10_000),
    interpretation: z.string().trim().min(1).max(20_000),
    sourceModule,
    sourceKind: name,
    sourceId: uuid,
    ...scope,
  })
  .strict();
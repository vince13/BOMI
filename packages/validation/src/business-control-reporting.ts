import { z } from "zod";

const uuid = z.string().uuid();
const nodeType = z.enum(["legal_entity", "business", "brand", "branch", "location"]);
const name = z.string().trim().min(1).max(500);
const scope = { scopeType: nodeType, scopeId: uuid };

export const operationalExceptionRecordSchema = z
  .object({
    sourceModule: z.string().trim().min(1).max(100),
    sourceKind: z.string().trim().min(1).max(100),
    sourceId: uuid,
    description: name,
    ...scope,
  })
  .strict();

export const operationalExceptionReviewSchema = z
  .object({
    finding: name,
  })
  .strict();
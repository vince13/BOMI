import { z } from "zod";

export const tenantAccessRequestSchema = z.object({
  requestedTenantId: z.string().uuid().nullable().optional(),
});

export type TenantAccessRequestInput = z.infer<typeof tenantAccessRequestSchema>;

export * from "./core-api";

export * from "./onboarding";

export * from "./forms";

export * from "./business-control-food";
export * from "./business-control-hospitality";
export * from "./business-control-construction";
export * from "./ai-analysis-sources";
export * from "./business-control-ai";
export * from "./ai-provider-infrastructure";
export * from "./business-control-reporting";
export * from "./storefront-commerce";
export * from "./recruitment";
export * from "./app-hub";
export * from "./moments";

import type {
  AppCatalogueEntry,
  AppInstallationDetail,
  AppInstallationSummary,
} from "../../../../packages/contracts/src/app-hub";
import { apiGet, requestBackend, type ApiResult } from "./api.server";
import { activeSessionWithRefresh } from "./session-active.server";

export type {
  AppCatalogueEntry,
  AppInstallationDetail,
  AppInstallationEvent,
  AppInstallationSummary,
  AppVersionSummary,
} from "../../../../packages/contracts/src/app-hub";

export interface AppHubBusinessContext {
  ok: boolean;
  businessId: string | null;
  businessName: string;
  message?: string;
}

export async function loadAppHubBusinessContext(): Promise<AppHubBusinessContext> {
  const session = await activeSessionWithRefresh();
  if (!session) {
    return { ok: false, businessId: null, businessName: "", message: "Sign in to manage applications." };
  }
  const contexts = await requestBackend<
    Array<{ tenantId: string; businessId: string; businessName: string }>
  >(session.token, session.tenantId, "/api/v1/auth/operating-contexts", { method: "GET" });
  if (!contexts.ok) {
    return {
      ok: false,
      businessId: null,
      businessName: "",
      message: contexts.message,
    };
  }
  const tenantContexts = contexts.data.filter((context) => context.tenantId === session.tenantId);
  const chosen =
    tenantContexts.find((context) => context.businessId === session.operatingBusinessId) ??
    tenantContexts[0] ??
    null;
  if (!chosen) {
    return {
      ok: false,
      businessId: null,
      businessName: "",
      message: "No active business is available for this account.",
    };
  }
  return { ok: true, businessId: chosen.businessId, businessName: chosen.businessName };
}

export function getAppCatalogue(businessId: string): Promise<ApiResult<AppCatalogueEntry[]>> {
  return apiGet<AppCatalogueEntry[]>(
    `/api/v1/apps/catalogue?businessId=${encodeURIComponent(businessId)}`,
  );
}

export function getAppInstallations(
  businessId: string,
): Promise<ApiResult<AppInstallationSummary[]>> {
  return apiGet<AppInstallationSummary[]>(
    `/api/v1/apps/installations?businessId=${encodeURIComponent(businessId)}`,
  );
}

export function getAppInstallation(id: string): Promise<ApiResult<AppInstallationDetail>> {
  return apiGet<AppInstallationDetail>(`/api/v1/apps/installations/${encodeURIComponent(id)}`);
}

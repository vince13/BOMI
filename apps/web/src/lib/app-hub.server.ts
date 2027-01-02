import type {
  AppCatalogueEntry,
  AppChannelAdapterSummary,
  AppChannelSummary,
  AppInstallationDetail,
  AppInstallationSummary,
  AppPlacementDetail,
  AppPlacementSummary,
  AvailableStorefrontSummary,
} from "../../../../packages/contracts/src/app-hub";
import { apiGet, requestBackend, type ApiResult } from "./api.server";
import { activeSessionWithRefresh } from "./session-active.server";

export type {
  AppCatalogueEntry,
  AppChannelAdapterSummary,
  AppChannelSummary,
  AppInstallationDetail,
  AppInstallationEvent,
  AppInstallationSummary,
  AppPlacementDetail,
  AppPlacementEvent,
  AppPlacementSummary,
  AppPlacementVersion,
  AppVersionSummary,
  AvailableStorefrontSummary,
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

export function getAppChannelAdapters(
  businessId: string,
): Promise<ApiResult<AppChannelAdapterSummary[]>> {
  return apiGet<AppChannelAdapterSummary[]>(
    `/api/v1/apps/channel-adapters?businessId=${encodeURIComponent(businessId)}`,
  );
}

export function getAppStorefronts(
  businessId: string,
): Promise<ApiResult<AvailableStorefrontSummary[]>> {
  return apiGet<AvailableStorefrontSummary[]>(
    `/api/v1/apps/storefronts?businessId=${encodeURIComponent(businessId)}`,
  );
}

export function getAppChannels(businessId: string): Promise<ApiResult<AppChannelSummary[]>> {
  return apiGet<AppChannelSummary[]>(
    `/api/v1/apps/channels?businessId=${encodeURIComponent(businessId)}`,
  );
}

export function getAppPlacements(businessId: string): Promise<ApiResult<AppPlacementSummary[]>> {
  return apiGet<AppPlacementSummary[]>(
    `/api/v1/apps/placements?businessId=${encodeURIComponent(businessId)}`,
  );
}

export function getAppPlacement(id: string): Promise<ApiResult<AppPlacementDetail>> {
  return apiGet<AppPlacementDetail>(`/api/v1/apps/placements/${encodeURIComponent(id)}`);
}

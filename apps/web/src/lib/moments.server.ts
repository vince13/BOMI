import type {
  MomentsEventCategory,
  MomentsEventDetail,
  MomentsEventSummary,
  MomentsMediaSummary,
} from "../../../../packages/contracts/src/moments";
import { apiGet, type ApiResult } from "./api.server";

export type {
  MomentsEventCategory,
  MomentsEventDetail,
  MomentsEventStats,
  MomentsEventSummary,
  MomentsMediaSummary,
  MomentsPublicGallery,
  MomentsPublicUploadContext,
  MomentsUploadGrantIssued,
  MomentsUploadGrantSummary,
} from "../../../../packages/contracts/src/moments";

export function getMomentsContext(businessId: string): Promise<
  ApiResult<{
    installationId: string;
    businessId: string;
    status: string;
    installedVersion: string;
    config: Record<string, unknown>;
  }>
> {
  return apiGet(`/api/v1/moments/context?businessId=${encodeURIComponent(businessId)}`);
}

export function getMomentsCategories(
  installationId: string,
): Promise<ApiResult<MomentsEventCategory[]>> {
  return apiGet(
    `/api/v1/moments/event-categories?installationId=${encodeURIComponent(installationId)}`,
  );
}

export function getMomentsEvents(businessId: string): Promise<ApiResult<MomentsEventSummary[]>> {
  return apiGet(`/api/v1/moments/events?businessId=${encodeURIComponent(businessId)}`);
}

export function getMomentsEvent(id: string): Promise<ApiResult<MomentsEventDetail>> {
  return apiGet(`/api/v1/moments/events/${encodeURIComponent(id)}`);
}

export function getMomentsEventMedia(
  eventId: string,
  status?: string,
): Promise<ApiResult<MomentsMediaSummary[]>> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return apiGet(`/api/v1/moments/events/${encodeURIComponent(eventId)}/media${query}`);
}

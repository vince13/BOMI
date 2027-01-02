export interface MomentsEventCategory {
  id: string;
  installationId: string;
  code: string;
  label: string;
  position: number;
  status: "active" | "archived";
  createdAt: string;
  updatedAt: string;
}

export interface MomentsEventStats {
  totalMedia: number;
  pendingMedia: number;
  approvedMedia: number;
  rejectedMedia: number;
  hiddenMedia: number;
  removedMedia: number;
}

export interface MomentsEventSummary {
  id: string;
  tenantId: string;
  businessId: string;
  installationId: string;
  categoryId: string;
  categoryLabel: string;
  categoryCode: string;
  name: string;
  celebrantOrOrganizer: string;
  eventDate: string;
  startTime: string | null;
  endTime: string | null;
  description: string | null;
  publicSlug: string;
  status: "active" | "suspended" | "archived";
  uploadStatus: "open" | "closed";
  galleryStatus: "draft" | "published" | "unpublished" | "suspended";
  galleryVisibility: "private" | "restricted" | "public";
  retentionHold: boolean;
  retentionHoldReason: string | null;
  retentionHoldSetAt: string | null;
  suspendedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  stats: MomentsEventStats;
}

export interface MomentsUploadGrantSummary {
  id: string;
  eventId: string;
  label: string | null;
  purpose: "upload";
  status: "active" | "revoked";
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface MomentsUploadGrantIssued {
  grant: MomentsUploadGrantSummary;
  token: string;
  uploadUrl: string;
  qrSvg: string;
}

export interface MomentsMediaSummary {
  id: string;
  publicReference: string;
  eventId: string;
  uploadGrantId: string;
  uploadGrantLabel: string | null;
  originalFilename: string | null;
  contentType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  moderationStatus: "pending" | "approved" | "rejected" | "hidden" | "removed";
  processingStatus: "pending" | "processing" | "ready" | "failed";
  moderationReason: string | null;
  retentionUntil: string;
  retentionHold: boolean;
  retentionHoldReason: string | null;
  uploadedAt: string;
  moderatedAt: string | null;
  hasThumbnail: boolean;
}

export interface MomentsShareGrantSummary {
  id: string;
  eventId: string;
  label: string | null;
  purpose: "gallery_view" | "gallery_download";
  status: "active" | "revoked";
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface MomentsShareGrantIssued {
  grant: MomentsShareGrantSummary;
  token: string;
  shareUrl: string;
  qrSvg: string;
}

export interface MomentsRemovalRequestSummary {
  id: string;
  publicReference: string;
  eventId: string;
  mediaId: string | null;
  mediaReference: string | null;
  reason: "privacy" | "consent" | "incorrect" | "other";
  details: string;
  requesterName: string | null;
  requesterContact: string | null;
  status: "open" | "in_review" | "resolved" | "declined";
  resolutionAction:
    | "remove_media"
    | "hide_media"
    | "reject_media"
    | "decline"
    | "resolve_no_action"
    | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MomentsConsentRecordSummary {
  publicReference: string | null;
  noticeVersion: string;
  consentGranted: boolean;
  capturedAt: string;
  mediaReference: string | null;
}

export interface MomentsPublicRemovalRequestResult {
  reference: string;
  createdAt: string;
}

export interface MomentsOperationalSummary {
  businessId: string;
  pendingModeration: number;
  approvedMedia: number;
  rejectedMedia: number;
  hiddenMedia: number;
  removedMedia: number;
  activeUploadGrants: number;
  expiredUploadGrants: number;
  pendingUploadSessions: number;
  failedUploadSessions: number;
  activeShareGrants: number;
  expiredShareGrants: number;
  openRemovalRequests: number;
  retentionDueMedia: number;
  retentionHeldEvents: number;
  retentionHeldMedia: number;
  downloadsAllowed24h: number;
  downloadsDenied24h: number;
  downloadEventsRetained: number;
  storageConfigured: boolean;
  storageLocalDisposable: boolean;
  monitoringExporterConfigured: boolean;
}

export interface MomentsEventDetail extends MomentsEventSummary {
  uploadGrants: MomentsUploadGrantSummary[];
  shareGrants: MomentsShareGrantSummary[];
  removalRequests: MomentsRemovalRequestSummary[];
  mediaCounts: MomentsEventStats;
}

export interface MomentsPublicUploadContext {
  eventName: string;
  celebrantOrOrganizer: string;
  eventDate: string;
  startTime: string | null;
  endTime: string | null;
  categoryLabel: string;
  expiresAt: string;
  uploadMaxBytes: number;
  allowedImageTypes: string[];
  retentionDays: number;
  consentNoticeVersion: string;
  consentNoticeTitle: string;
  consentNoticeText: string;
  removalRequestUrl: string;
  eventSlug: string;
}

export interface MomentsPublicUploadSession {
  uploadSessionId: string;
  upload?: {
    url: string;
    method: "PUT";
    headers: Record<string, string>;
    expiresInSeconds: number;
  };
  expiresAt: string;
  completed: boolean;
  duplicate: boolean;
}

export interface MomentsPublicGallery {
  event: {
    name: string;
    celebrantOrOrganizer: string;
    eventDate: string;
    startTime: string | null;
    endTime: string | null;
    description: string | null;
    categoryLabel: string;
  };
  media: Array<{
    reference: string;
    contentType: string;
    width: number | null;
    height: number | null;
    byteSize: number;
    uploadedAt: string;
    thumbnailUrl: string;
    contentUrl: string;
  }>;
}

export interface MomentsPublicShareGallery extends MomentsPublicGallery {
  eventSlug: string;
  purpose: "gallery_view" | "gallery_download";
  canDownload: boolean;
  expiresAt: string;
}

export interface MomentsStorefrontEventSummary {
  slug: string;
  name: string;
  celebrantOrOrganizer: string;
  categoryLabel: string;
  eventDate: string;
  startTime: string | null;
  endTime: string | null;
  description: string | null;
  uploadAvailable: boolean;
  approvedMediaCount: number;
  coverReference: string | null;
  coverContentType: string | null;
  coverWidth: number | null;
  coverHeight: number | null;
}

export interface MomentsStorefrontEventsResponse {
  contractVersion: "v1";
  events: MomentsStorefrontEventSummary[];
}

export interface MomentsStorefrontEventDetail {
  contractVersion: "v1";
  event: MomentsStorefrontEventSummary;
  media: Array<{
    reference: string;
    contentType: string;
    width: number | null;
    height: number | null;
    byteSize: number;
    uploadedAt: string;
    hasThumbnail: boolean;
  }>;
}

export interface MomentsStorefrontUploadLink {
  token: string;
  path: string;
  url: string;
  qrSvg: string;
  expiresAt: string;
  eventSlug: string;
}

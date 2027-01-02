import type {
  MomentsStorefrontEventDetail,
  MomentsStorefrontEventsResponse,
  MomentsStorefrontEventSummary,
  MomentsStorefrontUploadLink,
} from "@bomi/contracts";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  generateMomentsQrSvg,
  generateMomentsUploadToken,
  hashMomentsToken,
  momentsUploadUrl,
} from "./moments-qr";
import { getMomentsObjectBytes } from "./moments-storage";
import { momentsPublicObjectKeyTenant } from "./moments";

const SLUG = /^[a-z0-9][a-z0-9-]{1,80}$/;
const REFERENCE = /^MOM-[A-F0-9]{10}$/;

function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  const raw = String(value);
  return raw;
}

function isoRequired(value: unknown): string {
  return iso(value) ?? new Date(0).toISOString();
}

function timeString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const raw = String(value);
  return raw.length >= 5 ? raw.slice(0, 5) : raw;
}

interface StorefrontEventRow {
  [key: string]: unknown;
  slug: string;
  name: string;
  celebrant_or_organizer: string;
  category_label: string;
  event_date: unknown;
  start_time: unknown;
  end_time: unknown;
  description: string | null;
  upload_available: boolean;
  approved_media_count: number;
  cover_reference: string | null;
  cover_content_type: string | null;
  cover_width: number | null;
  cover_height: number | null;
}

function mapEventRow(row: StorefrontEventRow): MomentsStorefrontEventSummary {
  return {
    slug: row.slug,
    name: row.name,
    celebrantOrOrganizer: row.celebrant_or_organizer,
    categoryLabel: row.category_label,
    eventDate: isoRequired(row.event_date),
    startTime: timeString(row.start_time),
    endTime: timeString(row.end_time),
    description: row.description,
    uploadAvailable: row.upload_available === true,
    approvedMediaCount: Number(row.approved_media_count),
    coverReference: row.cover_reference,
    coverContentType: row.cover_content_type,
    coverWidth: row.cover_width,
    coverHeight: row.cover_height,
  };
}

export async function listStorefrontMomentsEvents(
  client: SessionQueryClient,
): Promise<MomentsStorefrontEventsResponse> {
  const result = await client.query<StorefrontEventRow>(
    "SELECT * FROM bomi.moments_storefront_public_events()",
  );
  return {
    contractVersion: "v1",
    events: result.rows.map(mapEventRow),
  };
}

export async function getStorefrontMomentsEvent(
  client: SessionQueryClient,
  slug: string,
): Promise<MomentsStorefrontEventDetail> {
  if (!SLUG.test(slug)) {
    throw new ApiException(404, "event_not_found", "Event was not found.");
  }
  const eventResult = await client.query<StorefrontEventRow>(
    "SELECT * FROM bomi.moments_storefront_public_event($1)",
    [slug],
  );
  const eventRow = eventResult.rows[0];
  if (!eventRow) {
    throw new ApiException(404, "event_not_found", "Event was not found.");
  }
  const mediaResult = await client.query<{
    media_reference: string;
    content_type: string;
    width: number | null;
    height: number | null;
    byte_size: string | number;
    uploaded_at: unknown;
    has_thumbnail: boolean;
  }>("SELECT * FROM bomi.moments_storefront_event_media($1)", [slug]);
  return {
    contractVersion: "v1",
    event: mapEventRow(eventRow),
    media: mediaResult.rows.map((row) => ({
      reference: row.media_reference,
      contentType: row.content_type,
      width: row.width,
      height: row.height,
      byteSize: Number(row.byte_size),
      uploadedAt: isoRequired(row.uploaded_at),
      hasThumbnail: row.has_thumbnail,
    })),
  };
}

export async function getStorefrontMomentsMedia(
  client: SessionQueryClient,
  slug: string,
  reference: string,
  derivative: "original" | "thumbnail",
): Promise<{ bytes: Buffer; contentType: string }> {
  if (!SLUG.test(slug) || !REFERENCE.test(reference)) {
    throw new ApiException(404, "media_not_found", "Media was not found.");
  }
  const result = await client.query<{ bucket: string; object_key: string; content_type: string }>(
    "SELECT * FROM bomi.moments_storefront_media_object($1, $2, $3)",
    [slug, reference, derivative],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiException(404, "media_not_found", "Media was not found.");
  }
  const bytes = await getMomentsObjectBytes({
    bucket: row.bucket,
    objectKey: row.object_key,
    tenantId: momentsPublicObjectKeyTenant(row.object_key),
  });
  return { bytes, contentType: row.content_type };
}

export async function createStorefrontMomentsUploadLink(
  client: SessionQueryClient,
  slug: string,
): Promise<MomentsStorefrontUploadLink> {
  if (!SLUG.test(slug)) {
    throw new ApiException(404, "event_not_found", "Event was not found.");
  }
  const rate = await client.query<{ allowed: boolean }>(
    "SELECT bomi.moments_rate_limit_hit($1, 20, 600) AS allowed",
    [`moments:storefront:upload-link:${slug}`],
  );
  if (rate.rows[0]?.allowed !== true) {
    throw new ApiException(429, "rate_limited", "Too many upload link requests. Please wait and try again.");
  }
  const { token, tokenHash } = generateMomentsUploadToken();
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
  let row: {
    grant_id: string;
    event_id: string;
    tenant_id: string;
    business_id: string;
    installation_id: string;
    expires_at: unknown;
  };
  try {
    const result = await client.query<typeof row>(
      `SELECT * FROM bomi.moments_storefront_create_upload_grant($1, $2, $3::timestamptz, $4)`,
      [slug, tokenHash, expiresAt.toISOString(), "Website upload entry"],
    );
    if (!result.rows[0]) {
      throw new ApiException(404, "event_not_found", "Event was not found.");
    }
    row = result.rows[0];
  } catch (error) {
    if (error instanceof ApiException) throw error;
    const record =
      typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
    const message = typeof record.message === "string" ? record.message : "";
    if (message === "event_not_public") {
      throw new ApiException(404, "event_not_found", "Event was not found.");
    }
    if (message === "upload_closed") {
      throw new ApiException(409, "upload_closed", "Guest uploads are closed for this event.");
    }
    if (message === "upload_invalid_request") {
      throw new ApiException(400, "validation_failed", "The upload link request is not valid.");
    }
    throw error;
  }
  const url = momentsUploadUrl(token);
  const qrSvg = await generateMomentsQrSvg(url);
  return {
    token,
    path: `/moments/upload/${encodeURIComponent(token)}`,
    url,
    qrSvg,
    expiresAt: isoRequired(row.expires_at),
    eventSlug: slug,
  };
}

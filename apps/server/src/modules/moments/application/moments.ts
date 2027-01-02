import { createHash, randomUUID } from "node:crypto";
import type {
  MomentsEventCategory,
  MomentsEventDetail,
  MomentsEventStats,
  MomentsEventSummary,
  MomentsMediaSummary,
  MomentsPublicGallery,
  MomentsPublicUploadContext,
  MomentsPublicUploadSession,
  MomentsUploadGrantIssued,
  MomentsUploadGrantSummary,
} from "@bomi/contracts";
import type {
  MomentsCategoryCreateInput,
  MomentsCategoryUpdateInput,
  MomentsEventCreateInput,
  MomentsEventGalleryInput,
  MomentsEventUpdateInput,
  MomentsEventUploadAccessInput,
  MomentsMediaModerateInput,
  MomentsPublicCompleteInput,
  MomentsPublicUploadIntentInput,
  MomentsUploadGrantCreateInput,
} from "@bomi/validation";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { assertScopeWithinOperatingBusiness } from "../../organisation/application/operating-context-enforcement";
import {
  permissionGranted,
  requirePermission,
} from "../../organisation/application/require-permission";
import { validateAndDeriveMomentsImage } from "./moments-image";
import {
  generateMomentsQrSvg,
  generateMomentsUploadToken,
  hashMomentsToken,
  MOMENTS_UPLOAD_TOKEN_PATTERN,
  momentsUploadUrl,
} from "./moments-qr";
import {
  createMomentsUploadIntent,
  deleteMomentsObject,
  getMomentsObjectBytes,
  getMomentsObjectMetadata,
  momentsBucketConfiguration,
  momentsDerivativeKey,
  putMomentsDerivative,
} from "./moments-storage";

export type MomentsPermissionCode =
  | "moments.events.manage"
  | "moments.media.moderate"
  | "moments.gallery.manage"
  | "moments.media.download";

const ALL_MOMENTS_READ_PERMISSIONS: readonly MomentsPermissionCode[] = [
  "moments.events.manage",
  "moments.media.moderate",
  "moments.gallery.manage",
  "moments.media.download",
];

const DEFAULT_CATEGORIES: ReadonlyArray<{
  code: string;
  label: string;
  position: number;
}> = [
  { code: "birthday", label: "Birthday", position: 10 },
  { code: "wedding", label: "Wedding", position: 20 },
  { code: "anniversary", label: "Anniversary", position: 30 },
  { code: "corporate-event", label: "Corporate event", position: 40 },
  { code: "graduation", label: "Graduation", position: 50 },
  { code: "celebration", label: "Celebration", position: 60 },
  { code: "other", label: "Other", position: 100 },
];

async function requireMomentsPermission(
  client: SessionQueryClient,
  permissionCode: MomentsPermissionCode,
  businessId: string,
): Promise<void> {
  await requirePermission(client, {
    table: "moments_permission_grants",
    permissionCode,
    scopeType: "business",
    scopeId: businessId,
  });
}

async function requireAnyMomentsPermission(
  client: SessionQueryClient,
  permissionCodes: readonly MomentsPermissionCode[],
  businessId: string,
): Promise<void> {
  await assertScopeWithinOperatingBusiness(client, "business", businessId);
  for (const permissionCode of permissionCodes) {
    if (
      await permissionGranted(client, {
        table: "moments_permission_grants",
        permissionCode,
        scopeType: "business",
        scopeId: businessId,
      })
    ) {
      return;
    }
  }
  throw new ApiException(403, "permission_denied", "Permission is not granted.");
}

async function currentActorId(client: SessionQueryClient): Promise<string> {
  const result = await client.query<{ actor: string | null }>(
    "SELECT bomi.current_user_account_id() AS actor",
  );
  const actor = result.rows[0]?.actor;
  if (!actor) throw new ApiException(403, "permission_denied", "Permission is not granted.");
  return actor;
}

function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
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

function objectOrEmpty(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function mapPgError(error: unknown, fallbackMessage: string): never {
  const record =
    typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  if (code === "42501") {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  if (code === "23505") {
    throw new ApiException(409, "moments_conflict", "A conflicting record already exists.");
  }
  if (code === "23503" || code === "23514" || code === "23502" || code === "22P02") {
    throw new ApiException(400, "validation_failed", fallbackMessage);
  }
  if (code === "40001") {
    throw new ApiException(409, "moments_conflict", "The record changed. Reload and retry.");
  }
  if (code === "P0001") {
    if (message === "upload_not_authorized") {
      throw new ApiException(403, "upload_link_unavailable", "This upload link is no longer available.");
    }
    if (message === "upload_invalid_request") {
      throw new ApiException(400, "validation_failed", "The upload request is not valid.");
    }
    if (message === "upload_invalid_type") {
      throw new ApiException(400, "upload_invalid_type", "This image type is not allowed for this event.");
    }
    if (message === "upload_too_large") {
      throw new ApiException(400, "upload_too_large", "This photo exceeds the event upload size limit.");
    }
    if (message === "upload_pending_limit") {
      throw new ApiException(429, "upload_pending_limit", "Finish or retry your current uploads before starting more.");
    }
    if (message === "upload_quantity_limit") {
      throw new ApiException(409, "upload_quantity_limit", "This event has reached its maximum number of photos.");
    }
    if (message === "upload_session_expired") {
      throw new ApiException(409, "upload_session_expired", "This upload session has expired. Please choose the photo again.");
    }
    if (message === "upload_session_unavailable") {
      throw new ApiException(409, "upload_session_unavailable", "This upload session is no longer available.");
    }
    if (message === "upload_storage_unavailable") {
      throw new ApiException(503, "moments_storage_not_configured", "Private photo storage is not configured.");
    }
    if (message === "upload_verification_failed") {
      throw new ApiException(400, "upload_verification_failed", "The uploaded photo could not be verified.");
    }
  }
  throw error;
}

async function currentTenantId(client: SessionQueryClient): Promise<string> {
  const result = await client.query<{ tenant_id: string | null }>(
    "SELECT bomi.current_tenant_id()::text AS tenant_id",
  );
  const tenantId = result.rows[0]?.tenant_id;
  if (!tenantId) {
    throw new ApiException(503, "tenant_context_missing", "Tenant context is not available.");
  }
  return tenantId;
}

async function recordMomentsAudit(
  client: SessionQueryClient,
  input: {
    action: string;
    objectType: string;
    objectId: string | null;
    payload: Record<string, unknown>;
  },
): Promise<void> {
  await client.query("SELECT bomi.record_moments_audit($1, $2, $3::uuid, $4::jsonb)", [
    input.action,
    input.objectType,
    input.objectId,
    JSON.stringify(input.payload),
  ]);
}

interface InstallationContextRow {
  [key: string]: unknown;
  id: string;
  tenant_id: string;
  business_id: string;
  status: string;
  installed_version: string;
  config: unknown;
}

async function loadMomentsInstallation(
  client: SessionQueryClient,
  installationId: string,
): Promise<InstallationContextRow> {
  const result = await client.query<InstallationContextRow>(
    `SELECT installation.id, installation.tenant_id, installation.business_id,
            installation.status, installation.installed_version,
            config_version.config
       FROM app_installations AS installation
       JOIN app_catalogue AS application ON application.id = installation.app_id
       LEFT JOIN LATERAL (
         SELECT config
           FROM app_installation_config_versions
          WHERE tenant_id = installation.tenant_id
            AND installation_id = installation.id
          ORDER BY version DESC
          LIMIT 1
       ) AS config_version ON true
      WHERE installation.tenant_id = bomi.current_tenant_id()
        AND installation.id = $1::uuid
        AND application.app_key = 'bomi.moments'`,
    [installationId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiException(404, "moments_installation_not_found", "BOMI Moments is not installed for this business.");
  }
  return row;
}

export async function getMomentsContext(client: SessionQueryClient, businessId: string) {
  await requireAnyMomentsPermission(client, ALL_MOMENTS_READ_PERMISSIONS, businessId);
  const result = await client.query<InstallationContextRow>(
    `SELECT installation.id, installation.tenant_id, installation.business_id,
            installation.status, installation.installed_version,
            config_version.config
       FROM app_installations AS installation
       JOIN app_catalogue AS application ON application.id = installation.app_id
       LEFT JOIN LATERAL (
         SELECT config
           FROM app_installation_config_versions
          WHERE tenant_id = installation.tenant_id
            AND installation_id = installation.id
          ORDER BY version DESC
          LIMIT 1
       ) AS config_version ON true
      WHERE installation.tenant_id = bomi.current_tenant_id()
        AND installation.business_id = $1::uuid
        AND application.app_key = 'bomi.moments'
        AND installation.status <> 'uninstalled'
      ORDER BY installation.installed_at DESC
      LIMIT 1`,
    [businessId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiException(404, "moments_installation_not_found", "BOMI Moments is not installed for this business.");
  }
  return {
    installationId: row.id,
    businessId: row.business_id,
    status: row.status,
    installedVersion: row.installed_version,
    config: objectOrEmpty(row.config),
  };
}

async function ensureDefaultCategories(
  client: SessionQueryClient,
  installation: InstallationContextRow,
): Promise<void> {
  const existing = await client.query<{ count: string }>(
    `SELECT count(*)::text AS count
       FROM moments_event_categories
      WHERE tenant_id = bomi.current_tenant_id()
        AND installation_id = $1::uuid`,
    [installation.id],
  );
  if (Number(existing.rows[0]?.count ?? "0") > 0) return;
  const actor = await currentActorId(client);
  for (const category of DEFAULT_CATEGORIES) {
    await client.query(
      `INSERT INTO moments_event_categories
         (tenant_id, business_id, installation_id, code, label, position, status, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, 'active', $6::uuid)
       ON CONFLICT (tenant_id, installation_id, code) DO NOTHING`,
      [installation.business_id, installation.id, category.code, category.label, category.position, actor],
    );
  }
}

interface CategoryRow {
  [key: string]: unknown;
  id: string;
  tenant_id: string;
  business_id: string;
  installation_id: string;
  code: string;
  label: string;
  position: number;
  status: string;
  created_at: unknown;
  updated_at: unknown;
}

function mapCategory(row: CategoryRow): MomentsEventCategory {
  return {
    id: row.id,
    installationId: row.installation_id,
    code: row.code,
    label: row.label,
    position: Number(row.position),
    status: row.status as MomentsEventCategory["status"],
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

export async function listEventCategories(
  client: SessionQueryClient,
  installationId: string,
): Promise<MomentsEventCategory[]> {
  const installation = await loadMomentsInstallation(client, installationId);
  await requireAnyMomentsPermission(
    client,
    ["moments.events.manage", "moments.media.moderate", "moments.gallery.manage"],
    installation.business_id,
  );
  await ensureDefaultCategories(client, installation);
  const result = await client.query<CategoryRow>(
    `SELECT id, tenant_id, business_id, installation_id, code, label, position,
            status, created_at, updated_at
       FROM moments_event_categories
      WHERE tenant_id = bomi.current_tenant_id()
        AND installation_id = $1::uuid
      ORDER BY position, label, id`,
    [installationId],
  );
  return result.rows.map(mapCategory);
}

export async function createEventCategory(
  client: SessionQueryClient,
  input: MomentsCategoryCreateInput,
): Promise<MomentsEventCategory> {
  const installation = await loadMomentsInstallation(client, input.installationId);
  await requireMomentsPermission(client, "moments.events.manage", installation.business_id);
  if (installation.status === "suspended" || installation.status === "uninstalled") {
    throw new ApiException(409, "invalid_installation_state", "BOMI Moments is not active for this business.");
  }
  const actor = await currentActorId(client);
  try {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO moments_event_categories
         (tenant_id, business_id, installation_id, code, label, position, status, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, 'active', $6::uuid)
       RETURNING id`,
      [installation.business_id, installation.id, input.code, input.label, input.position, actor],
    );
    const categoryId = inserted.rows[0]?.id ?? "";
    await recordMomentsAudit(client, {
      action: "moments.category_created",
      objectType: "moments_event_category",
      objectId: categoryId,
      payload: {
        businessId: installation.business_id,
        installationId: installation.id,
        code: input.code,
        label: input.label,
      },
    });
    const loaded = await client.query<CategoryRow>(
      `SELECT id, tenant_id, business_id, installation_id, code, label, position,
              status, created_at, updated_at
         FROM moments_event_categories
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
      [categoryId],
    );
    return mapCategory(loaded.rows[0]!);
  } catch (error) {
    mapPgError(error, "The event category is not valid.");
  }
}

export async function updateEventCategory(
  client: SessionQueryClient,
  categoryId: string,
  input: MomentsCategoryUpdateInput,
): Promise<MomentsEventCategory> {
  const existing = await client.query<CategoryRow>(
    `SELECT id, tenant_id, business_id, installation_id, code, label, position,
            status, created_at, updated_at
       FROM moments_event_categories
      WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [categoryId],
  );
  const row = existing.rows[0];
  if (!row) throw new ApiException(404, "category_not_found", "Event category was not found.");
  await requireMomentsPermission(client, "moments.events.manage", row.business_id);
  if (row.status === "archived" && input.status !== undefined && input.status !== "archived") {
    throw new ApiException(409, "category_archived", "An archived category cannot be reactivated.");
  }
  try {
    await client.query(
      `UPDATE moments_event_categories
          SET label = COALESCE($2, label),
              position = COALESCE($3, position),
              status = COALESCE($4, status),
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [categoryId, input.label ?? null, input.position ?? null, input.status ?? null],
    );
    await recordMomentsAudit(client, {
      action: "moments.category_updated",
      objectType: "moments_event_category",
      objectId: categoryId,
      payload: { businessId: row.business_id, fields: Object.keys(input) },
    });
    const loaded = await client.query<CategoryRow>(
      `SELECT id, tenant_id, business_id, installation_id, code, label, position,
              status, created_at, updated_at
         FROM moments_event_categories
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
      [categoryId],
    );
    return mapCategory(loaded.rows[0]!);
  } catch (error) {
    mapPgError(error, "The event category update is not valid.");
  }
}

interface EventRow {
  [key: string]: unknown;
  id: string;
  tenant_id: string;
  business_id: string;
  installation_id: string;
  category_id: string;
  category_code: string;
  category_label: string;
  name: string;
  celebrant_or_organizer: string;
  event_date: unknown;
  start_time: unknown;
  end_time: unknown;
  description: string | null;
  public_slug: string;
  status: string;
  upload_status: string;
  gallery_status: string;
  gallery_visibility: string;
  suspended_at: unknown;
  archived_at: unknown;
  created_at: unknown;
  updated_at: unknown;
  total_media: number;
  pending_media: number;
  approved_media: number;
  rejected_media: number;
  hidden_media: number;
  removed_media: number;
}

const EVENT_SELECT = `
  SELECT event.id, event.tenant_id, event.business_id, event.installation_id,
         event.category_id, category.code AS category_code, category.label AS category_label,
         event.name, event.celebrant_or_organizer, event.event_date::text AS event_date, event.start_time,
         event.end_time, event.description, event.public_slug, event.status,
         event.upload_status, event.gallery_status, event.gallery_visibility,
         event.suspended_at, event.archived_at, event.created_at, event.updated_at,
         COALESCE(stats.total_media, 0)::int AS total_media,
         COALESCE(stats.pending_media, 0)::int AS pending_media,
         COALESCE(stats.approved_media, 0)::int AS approved_media,
         COALESCE(stats.rejected_media, 0)::int AS rejected_media,
         COALESCE(stats.hidden_media, 0)::int AS hidden_media,
         COALESCE(stats.removed_media, 0)::int AS removed_media
    FROM moments_events AS event
    JOIN moments_event_categories AS category
      ON category.id = event.category_id
     AND category.tenant_id = event.tenant_id
    LEFT JOIN LATERAL (
      SELECT count(*) FILTER (WHERE media.moderation_status <> 'removed') AS total_media,
             count(*) FILTER (WHERE media.moderation_status = 'pending') AS pending_media,
             count(*) FILTER (WHERE media.moderation_status = 'approved') AS approved_media,
             count(*) FILTER (WHERE media.moderation_status = 'rejected') AS rejected_media,
             count(*) FILTER (WHERE media.moderation_status = 'hidden') AS hidden_media,
             count(*) FILTER (WHERE media.moderation_status = 'removed') AS removed_media
        FROM moments_media AS media
       WHERE media.tenant_id = event.tenant_id
         AND media.event_id = event.id
    ) AS stats ON true
`;

function mapStats(row: EventRow): MomentsEventStats {
  return {
    totalMedia: Number(row.total_media),
    pendingMedia: Number(row.pending_media),
    approvedMedia: Number(row.approved_media),
    rejectedMedia: Number(row.rejected_media),
    hiddenMedia: Number(row.hidden_media),
    removedMedia: Number(row.removed_media),
  };
}

function mapEvent(row: EventRow): MomentsEventSummary {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    businessId: row.business_id,
    installationId: row.installation_id,
    categoryId: row.category_id,
    categoryCode: row.category_code,
    categoryLabel: row.category_label,
    name: row.name,
    celebrantOrOrganizer: row.celebrant_or_organizer,
    eventDate: isoRequired(row.event_date),
    startTime: timeString(row.start_time),
    endTime: timeString(row.end_time),
    description: row.description,
    publicSlug: row.public_slug,
    status: row.status as MomentsEventSummary["status"],
    uploadStatus: row.upload_status as MomentsEventSummary["uploadStatus"],
    galleryStatus: row.gallery_status as MomentsEventSummary["galleryStatus"],
    galleryVisibility: row.gallery_visibility as MomentsEventSummary["galleryVisibility"],
    suspendedAt: iso(row.suspended_at),
    archivedAt: iso(row.archived_at),
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
    stats: mapStats(row),
  };
}

async function loadEventRow(client: SessionQueryClient, eventId: string): Promise<EventRow> {
  const result = await client.query<EventRow>(
    `${EVENT_SELECT}
      WHERE event.tenant_id = bomi.current_tenant_id()
        AND event.id = $1::uuid`,
    [eventId],
  );
  const row = result.rows[0];
  if (!row) throw new ApiException(404, "event_not_found", "Event was not found.");
  return row;
}

interface UploadGrantRow {
  [key: string]: unknown;
  id: string;
  event_id: string;
  label: string | null;
  purpose: string;
  status: string;
  expires_at: unknown;
  revoked_at: unknown;
  created_at: unknown;
}

function mapGrant(row: UploadGrantRow): MomentsUploadGrantSummary {
  return {
    id: row.id,
    eventId: row.event_id,
    label: row.label,
    purpose: "upload",
    status: row.status as MomentsUploadGrantSummary["status"],
    expiresAt: isoRequired(row.expires_at),
    revokedAt: iso(row.revoked_at),
    createdAt: isoRequired(row.created_at),
  };
}

async function loadUploadGrants(
  client: SessionQueryClient,
  eventId: string,
): Promise<MomentsUploadGrantSummary[]> {
  const result = await client.query<UploadGrantRow>(
    `SELECT id, event_id, label, purpose, status, expires_at, revoked_at, created_at
       FROM moments_upload_grants
      WHERE tenant_id = bomi.current_tenant_id()
        AND event_id = $1::uuid
      ORDER BY created_at DESC, id DESC`,
    [eventId],
  );
  return result.rows.map(mapGrant);
}

async function loadEventDetail(client: SessionQueryClient, eventId: string): Promise<MomentsEventDetail> {
  const row = await loadEventRow(client, eventId);
  const grants = await loadUploadGrants(client, eventId);
  const summary = mapEvent(row);
  return {
    ...summary,
    uploadGrants: grants,
    mediaCounts: summary.stats,
  };
}

export async function listEvents(
  client: SessionQueryClient,
  businessId: string,
): Promise<MomentsEventSummary[]> {
  await requireAnyMomentsPermission(client, ALL_MOMENTS_READ_PERMISSIONS, businessId);
  const result = await client.query<EventRow>(
    `${EVENT_SELECT}
      WHERE event.tenant_id = bomi.current_tenant_id()
        AND event.business_id = $1::uuid
      ORDER BY event.event_date DESC, event.created_at DESC, event.id`,
    [businessId],
  );
  return result.rows.map(mapEvent);
}

export async function getEvent(
  client: SessionQueryClient,
  eventId: string,
): Promise<MomentsEventDetail> {
  const row = await loadEventRow(client, eventId);
  await requireAnyMomentsPermission(client, ALL_MOMENTS_READ_PERMISSIONS, row.business_id);
  return loadEventDetail(client, eventId);
}

function slugifyEventName(value: string): string {
  const base = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 68);
  return base.length >= 2 ? base : "event";
}

async function assertSlugAvailable(
  client: SessionQueryClient,
  slug: string,
  excludeEventId: string | null = null,
): Promise<void> {
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM moments_events
      WHERE public_slug = $1
        AND ($2::uuid IS NULL OR id <> $2::uuid)
      LIMIT 1`,
    [slug, excludeEventId],
  );
  if (existing.rows[0]) {
    throw new ApiException(409, "event_slug_taken", "That event public slug is already in use.");
  }
}

async function resolveUniqueSlug(client: SessionQueryClient, base: string): Promise<string> {
  let candidate = base;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM moments_events WHERE public_slug = $1 LIMIT 1`,
      [candidate],
    );
    if (!existing.rows[0]) return candidate;
    const suffix = randomUUID().replace(/-/g, "").slice(0, 4);
    candidate = `${base.slice(0, 70)}-${suffix}`;
  }
  throw new ApiException(409, "event_slug_taken", "A unique event slug could not be generated.");
}

async function resolveCategoryId(
  client: SessionQueryClient,
  installation: InstallationContextRow,
  input: { categoryId?: string; categoryCode?: string },
): Promise<string> {
  if (input.categoryId) {
    const result = await client.query<{ id: string }>(
      `SELECT id FROM moments_event_categories
        WHERE tenant_id = bomi.current_tenant_id()
          AND installation_id = $1::uuid
          AND id = $2::uuid
          AND status = 'active'`,
      [installation.id, input.categoryId],
    );
    if (!result.rows[0]) {
      throw new ApiException(400, "validation_failed", "Choose an active category for this installation.");
    }
    return result.rows[0].id;
  }
  const code = input.categoryCode ?? "other";
  const result = await client.query<{ id: string }>(
    `SELECT id FROM moments_event_categories
      WHERE tenant_id = bomi.current_tenant_id()
        AND installation_id = $1::uuid
        AND code = $2
        AND status = 'active'`,
    [installation.id, code],
  );
  if (!result.rows[0]) {
    throw new ApiException(400, "validation_failed", "Choose an active category for this installation.");
  }
  return result.rows[0].id;
}

export async function createEvent(
  client: SessionQueryClient,
  input: MomentsEventCreateInput,
): Promise<MomentsEventDetail> {
  const installation = await loadMomentsInstallation(client, input.installationId);
  await requireMomentsPermission(client, "moments.events.manage", installation.business_id);
  if (installation.status === "suspended" || installation.status === "uninstalled") {
    throw new ApiException(409, "invalid_installation_state", "BOMI Moments is not active for this business.");
  }
  await ensureDefaultCategories(client, installation);
  const categoryId = await resolveCategoryId(client, installation, input);
  let slug: string;
  if (input.publicSlug) {
    await assertSlugAvailable(client, input.publicSlug);
    slug = input.publicSlug;
  } else {
    slug = await resolveUniqueSlug(client, slugifyEventName(input.name));
  }
  const config = objectOrEmpty(installation.config);
  const uploadStatus =
    config.guestUploadsEnabledByDefault === false ? "closed" : "open";
  const galleryVisibility =
    config.defaultGalleryVisibility === "public" || config.defaultGalleryVisibility === "restricted"
      ? config.defaultGalleryVisibility
      : "private";
  const actor = await currentActorId(client);
  let eventId: string;
  try {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO moments_events
         (tenant_id, business_id, installation_id, category_id, name,
          celebrant_or_organizer, event_date, start_time, end_time, description,
          public_slug, status, upload_status, gallery_status, gallery_visibility, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, $5,
               $6::date, $7::time, $8::time, $9, $10, 'active', $11, 'draft', $12, $13::uuid)
       RETURNING id`,
      [
        installation.business_id,
        installation.id,
        categoryId,
        input.name,
        input.celebrantOrOrganizer,
        input.eventDate,
        input.startTime ?? null,
        input.endTime ?? null,
        input.description ?? null,
        slug,
        uploadStatus,
        galleryVisibility,
        actor,
      ],
    );
    eventId = inserted.rows[0]?.id ?? "";
    await recordMomentsAudit(client, {
      action: "moments.event_created",
      objectType: "moments_event",
      objectId: eventId,
      payload: {
        businessId: installation.business_id,
        installationId: installation.id,
        categoryId,
        publicSlug: slug,
        uploadStatus,
        galleryVisibility,
      },
    });
  } catch (error) {
    mapPgError(error, "The event request is not valid.");
  }
  return loadEventDetail(client, eventId);
}

export async function updateEvent(
  client: SessionQueryClient,
  eventId: string,
  input: MomentsEventUpdateInput,
): Promise<MomentsEventDetail> {
  const row = await loadEventRow(client, eventId);
  await requireMomentsPermission(client, "moments.events.manage", row.business_id);
  if (row.status === "archived") {
    throw new ApiException(409, "event_archived", "An archived event cannot be edited.");
  }
  const sets: string[] = [];
  const params: unknown[] = [eventId];
  const add = (column: string, value: unknown, cast = "") => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast}`);
  };
  if (input.name !== undefined) add("name", input.name);
  if (input.celebrantOrOrganizer !== undefined) add("celebrant_or_organizer", input.celebrantOrOrganizer);
  if (input.categoryId !== undefined) {
    const installation: InstallationContextRow = {
      id: row.installation_id,
      tenant_id: row.tenant_id,
      business_id: row.business_id,
      status: "active",
      installed_version: "",
      config: {},
    };
    const categoryId = await resolveCategoryId(client, installation, { categoryId: input.categoryId });
    add("category_id", categoryId, "::uuid");
  }
  if (input.eventDate !== undefined) add("event_date", input.eventDate, "::date");
  if (input.startTime !== undefined) add("start_time", input.startTime, "::time");
  if (input.endTime !== undefined) add("end_time", input.endTime, "::time");
  if (input.description !== undefined) add("description", input.description);
  if (input.publicSlug !== undefined) {
    await assertSlugAvailable(client, input.publicSlug, eventId);
    add("public_slug", input.publicSlug);
  }
  sets.push("updated_at = now()");
  try {
    await client.query(
      `UPDATE moments_events SET ${sets.join(", ")}
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
      params,
    );
    await recordMomentsAudit(client, {
      action: "moments.event_updated",
      objectType: "moments_event",
      objectId: eventId,
      payload: { businessId: row.business_id, fields: Object.keys(input) },
    });
  } catch (error) {
    mapPgError(error, "The event update is not valid.");
  }
  return loadEventDetail(client, eventId);
}

export async function suspendEvent(
  client: SessionQueryClient,
  eventId: string,
  input: { reason?: string },
): Promise<MomentsEventDetail> {
  const row = await loadEventRow(client, eventId);
  await requireMomentsPermission(client, "moments.events.manage", row.business_id);
  if (row.status !== "active") {
    throw new ApiException(409, "invalid_event_state", "Only an active event can be suspended.");
  }
  const actor = await currentActorId(client);
  try {
    await client.query(
      `UPDATE moments_events
          SET status = 'suspended', suspended_at = now(), suspended_by = $2::uuid, updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
      [eventId, actor],
    );
    await recordMomentsAudit(client, {
      action: "moments.event_suspended",
      objectType: "moments_event",
      objectId: eventId,
      payload: { businessId: row.business_id, reason: input.reason ?? null },
    });
  } catch (error) {
    mapPgError(error, "The event could not be suspended.");
  }
  return loadEventDetail(client, eventId);
}

export async function reactivateEvent(
  client: SessionQueryClient,
  eventId: string,
  input: { reason?: string },
): Promise<MomentsEventDetail> {
  const row = await loadEventRow(client, eventId);
  await requireMomentsPermission(client, "moments.events.manage", row.business_id);
  if (row.status !== "suspended") {
    throw new ApiException(409, "invalid_event_state", "Only a suspended event can be reactivated.");
  }
  try {
    await client.query(
      `UPDATE moments_events
          SET status = 'active', suspended_at = NULL, suspended_by = NULL, updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
      [eventId],
    );
    await recordMomentsAudit(client, {
      action: "moments.event_reactivated",
      objectType: "moments_event",
      objectId: eventId,
      payload: { businessId: row.business_id, reason: input.reason ?? null },
    });
  } catch (error) {
    mapPgError(error, "The event could not be reactivated.");
  }
  return loadEventDetail(client, eventId);
}

export async function archiveEvent(
  client: SessionQueryClient,
  eventId: string,
  input: { reason?: string },
): Promise<MomentsEventDetail> {
  const row = await loadEventRow(client, eventId);
  await requireMomentsPermission(client, "moments.events.manage", row.business_id);
  if (row.status === "archived") {
    throw new ApiException(409, "event_archived", "This event is already archived.");
  }
  const actor = await currentActorId(client);
  try {
    await client.query(
      `UPDATE moments_events
          SET status = 'archived', upload_status = 'closed', archived_at = now(),
              archived_by = $2::uuid, updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
      [eventId, actor],
    );
    await recordMomentsAudit(client, {
      action: "moments.event_archived",
      objectType: "moments_event",
      objectId: eventId,
      payload: { businessId: row.business_id, reason: input.reason ?? null },
    });
  } catch (error) {
    mapPgError(error, "The event could not be archived.");
  }
  return loadEventDetail(client, eventId);
}

export async function setEventUploadAccess(
  client: SessionQueryClient,
  eventId: string,
  input: MomentsEventUploadAccessInput,
): Promise<MomentsEventDetail> {
  const row = await loadEventRow(client, eventId);
  await requireMomentsPermission(client, "moments.events.manage", row.business_id);
  if (row.status === "archived") {
    throw new ApiException(409, "event_archived", "An archived event cannot change upload access.");
  }
  try {
    await client.query(
      `UPDATE moments_events
          SET upload_status = $2, updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
      [eventId, input.uploadStatus],
    );
    await recordMomentsAudit(client, {
      action: "moments.event_upload_access_changed",
      objectType: "moments_event",
      objectId: eventId,
      payload: {
        businessId: row.business_id,
        previousStatus: row.upload_status,
        uploadStatus: input.uploadStatus,
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    mapPgError(error, "The upload access setting is not valid.");
  }
  return loadEventDetail(client, eventId);
}

export async function setEventGallery(
  client: SessionQueryClient,
  eventId: string,
  input: MomentsEventGalleryInput,
): Promise<MomentsEventDetail> {
  const row = await loadEventRow(client, eventId);
  await requireMomentsPermission(client, "moments.gallery.manage", row.business_id);
  if (row.status === "archived") {
    throw new ApiException(409, "event_archived", "An archived event cannot change its gallery.");
  }
  const nextStatus = input.galleryStatus ?? row.gallery_status;
  const nextVisibility = input.galleryVisibility ?? row.gallery_visibility;
  if (nextStatus !== row.gallery_status) {
    const allowed =
      (row.gallery_status === "draft" && ["published", "unpublished"].includes(nextStatus)) ||
      (row.gallery_status === "published" && ["unpublished", "suspended"].includes(nextStatus)) ||
      (row.gallery_status === "unpublished" && nextStatus === "published") ||
      (row.gallery_status === "suspended" && ["published", "unpublished"].includes(nextStatus));
    if (!allowed) {
      throw new ApiException(409, "invalid_gallery_state", "That gallery state change is not allowed.");
    }
  }
  try {
    await client.query(
      `UPDATE moments_events
          SET gallery_status = $2,
              gallery_visibility = $3,
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
      [eventId, nextStatus, nextVisibility],
    );
    const action =
      nextStatus !== row.gallery_status
        ? nextStatus === "published"
          ? "moments.gallery_published"
          : nextStatus === "suspended"
            ? "moments.gallery_suspended"
            : "moments.gallery_unpublished"
        : "moments.gallery_visibility_changed";
    await recordMomentsAudit(client, {
      action,
      objectType: "moments_event",
      objectId: eventId,
      payload: {
        businessId: row.business_id,
        previousStatus: row.gallery_status,
        galleryStatus: nextStatus,
        previousVisibility: row.gallery_visibility,
        galleryVisibility: nextVisibility,
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    mapPgError(error, "The gallery setting is not valid.");
  }
  return loadEventDetail(client, eventId);
}

export async function listUploadGrants(
  client: SessionQueryClient,
  eventId: string,
): Promise<MomentsUploadGrantSummary[]> {
  const row = await loadEventRow(client, eventId);
  await requireAnyMomentsPermission(
    client,
    ["moments.events.manage", "moments.media.moderate", "moments.gallery.manage"],
    row.business_id,
  );
  return loadUploadGrants(client, eventId);
}

export async function createUploadGrant(
  client: SessionQueryClient,
  eventId: string,
  input: MomentsUploadGrantCreateInput,
): Promise<MomentsUploadGrantIssued> {
  const row = await loadEventRow(client, eventId);
  await requireMomentsPermission(client, "moments.events.manage", row.business_id);
  if (row.status === "archived") {
    throw new ApiException(409, "event_archived", "An archived event cannot issue guest upload access.");
  }
  const { token, tokenHash } = generateMomentsUploadToken();
  const expiresAt = new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000);
  const actor = await currentActorId(client);
  let grantId: string;
  try {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO moments_upload_grants
         (tenant_id, business_id, installation_id, event_id, label, token_hash,
          purpose, status, expires_at, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, $5,
               'upload', 'active', $6::timestamptz, $7::uuid)
       RETURNING id`,
      [
        row.business_id,
        row.installation_id,
        eventId,
        input.label ?? null,
        tokenHash,
        expiresAt.toISOString(),
        actor,
      ],
    );
    grantId = inserted.rows[0]?.id ?? "";
    await recordMomentsAudit(client, {
      action: "moments.upload_grant_issued",
      objectType: "moments_upload_grant",
      objectId: grantId,
      payload: {
        businessId: row.business_id,
        eventId,
        expiresAt: expiresAt.toISOString(),
        label: input.label ?? null,
      },
    });
  } catch (error) {
    mapPgError(error, "The guest upload grant could not be created.");
  }
  const grants = await loadUploadGrants(client, eventId);
  const grant = grants.find((item) => item.id === grantId);
  if (!grant) throw new ApiException(503, "upload_grant_not_created", "The upload grant could not be created.");
  const uploadUrl = momentsUploadUrl(token);
  let qrSvg: string;
  try {
    qrSvg = await generateMomentsQrSvg(uploadUrl);
  } catch {
    throw new ApiException(503, "qr_generation_failed", "The QR code could not be generated.");
  }
  return { grant, token, uploadUrl, qrSvg };
}

export async function revokeUploadGrant(
  client: SessionQueryClient,
  grantId: string,
): Promise<MomentsUploadGrantSummary> {
  const existing = await client.query<UploadGrantRow>(
    `SELECT id, event_id, label, purpose, status, expires_at, revoked_at, created_at,
            business_id
       FROM moments_upload_grants
      WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [grantId],
  );
  const row = existing.rows[0] as (UploadGrantRow & { business_id: string }) | undefined;
  if (!row) throw new ApiException(404, "upload_grant_not_found", "Upload grant was not found.");
  await requireMomentsPermission(client, "moments.events.manage", row.business_id);
  if (row.status === "revoked") return mapGrant(row);
  const actor = await currentActorId(client);
  try {
    await client.query(
      `UPDATE moments_upload_grants
          SET status = 'revoked', revoked_at = now(), revoked_by = $2::uuid
        WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
      [grantId, actor],
    );
    await recordMomentsAudit(client, {
      action: "moments.upload_grant_revoked",
      objectType: "moments_upload_grant",
      objectId: grantId,
      payload: { businessId: row.business_id, eventId: row.event_id },
    });
  } catch (error) {
    mapPgError(error, "The guest upload grant could not be revoked.");
  }
  const loaded = await client.query<UploadGrantRow>(
    `SELECT id, event_id, label, purpose, status, expires_at, revoked_at, created_at
       FROM moments_upload_grants
      WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [grantId],
  );
  return mapGrant(loaded.rows[0]!);
}

interface MediaRow {
  [key: string]: unknown;
  id: string;
  public_reference: string;
  event_id: string;
  upload_grant_id: string;
  upload_grant_label: string | null;
  original_filename: string | null;
  content_type: string;
  byte_size: string | number;
  width: number | null;
  height: number | null;
  moderation_status: string;
  processing_status: string;
  moderation_reason: string | null;
  retention_until: unknown;
  uploaded_at: unknown;
  moderated_at: unknown;
  has_thumbnail: boolean;
}

const MEDIA_SELECT = `
  SELECT media.id, media.public_reference, media.event_id, media.upload_grant_id,
         grant_row.label AS upload_grant_label, media.original_filename, media.content_type,
         media.byte_size, media.width, media.height, media.moderation_status,
         media.processing_status, media.moderation_reason, media.retention_until,
         media.uploaded_at, media.moderated_at,
         EXISTS (
           SELECT 1 FROM moments_media_derivatives AS derivative
            WHERE derivative.media_id = media.id AND derivative.kind = 'thumbnail'
         ) AS has_thumbnail
    FROM moments_media AS media
    LEFT JOIN moments_upload_grants AS grant_row
      ON grant_row.id = media.upload_grant_id
     AND grant_row.tenant_id = media.tenant_id
`;

function mapMedia(row: MediaRow): MomentsMediaSummary {
  return {
    id: row.id,
    publicReference: row.public_reference,
    eventId: row.event_id,
    uploadGrantId: row.upload_grant_id,
    uploadGrantLabel: row.upload_grant_label,
    originalFilename: row.original_filename,
    contentType: row.content_type,
    byteSize: Number(row.byte_size),
    width: row.width,
    height: row.height,
    moderationStatus: row.moderation_status as MomentsMediaSummary["moderationStatus"],
    processingStatus: row.processing_status as MomentsMediaSummary["processingStatus"],
    moderationReason: row.moderation_reason,
    retentionUntil: isoRequired(row.retention_until),
    uploadedAt: isoRequired(row.uploaded_at),
    moderatedAt: iso(row.moderated_at),
    hasThumbnail: row.has_thumbnail,
  };
}

export async function listEventMedia(
  client: SessionQueryClient,
  eventId: string,
  status?: string,
): Promise<MomentsMediaSummary[]> {
  const event = await loadEventRow(client, eventId);
  await requireAnyMomentsPermission(client, ALL_MOMENTS_READ_PERMISSIONS, event.business_id);
  const params: unknown[] = [eventId];
  let statusFilter = "";
  if (status) {
    params.push(status);
    statusFilter = ` AND media.moderation_status = $${params.length}`;
  }
  const result = await client.query<MediaRow>(
    `${MEDIA_SELECT}
      WHERE media.tenant_id = bomi.current_tenant_id()
        AND media.event_id = $1::uuid${statusFilter}
      ORDER BY media.uploaded_at DESC, media.id`,
    params,
  );
  return result.rows.map(mapMedia);
}

export async function moderateMedia(
  client: SessionQueryClient,
  mediaId: string,
  input: MomentsMediaModerateInput,
): Promise<MomentsMediaSummary> {
  const existing = await client.query<MediaRow>(
    `${MEDIA_SELECT}
      WHERE media.tenant_id = bomi.current_tenant_id()
        AND media.id = $1::uuid`,
    [mediaId],
  );
  const row = existing.rows[0];
  if (!row) throw new ApiException(404, "media_not_found", "Media was not found.");
  const businessResult = await client.query<{ business_id: string; moderation_status: string }>(
    `SELECT business_id, moderation_status FROM moments_media
      WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [mediaId],
  );
  const business = businessResult.rows[0];
  if (!business) throw new ApiException(404, "media_not_found", "Media was not found.");
  await requireMomentsPermission(client, "moments.media.moderate", business.business_id);
  const targetStatus =
    input.decision === "approve"
      ? "approved"
      : input.decision === "reject"
        ? "rejected"
        : input.decision === "hide"
          ? "hidden"
          : "removed";
  if (business.moderation_status === "removed") {
    throw new ApiException(409, "media_removed", "Removed media is terminal.");
  }
  const actor = await currentActorId(client);
  try {
    if (business.moderation_status !== targetStatus) {
      await client.query(
        `UPDATE moments_media
            SET moderation_status = $2,
                moderated_at = now(),
                moderated_by = $3::uuid,
                moderation_reason = $4,
                updated_at = now()
          WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [mediaId, targetStatus, actor, input.reason ?? null],
      );
    }
    const action =
      input.decision === "approve"
        ? "moments.media_approved"
        : input.decision === "reject"
          ? "moments.media_rejected"
          : input.decision === "hide"
            ? "moments.media_hidden"
            : "moments.media_removed";
    await recordMomentsAudit(client, {
      action,
      objectType: "moments_media",
      objectId: mediaId,
      payload: {
        businessId: business.business_id,
        eventId: row.event_id,
        previousStatus: business.moderation_status,
        moderationStatus: targetStatus,
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    mapPgError(error, "The moderation decision is not valid.");
  }
  const updated = await client.query<MediaRow>(
    `${MEDIA_SELECT}
      WHERE media.tenant_id = bomi.current_tenant_id() AND media.id = $1::uuid`,
    [mediaId],
  );
  return mapMedia(updated.rows[0]!);
}

export async function getOperatorMediaContent(
  client: SessionQueryClient,
  mediaId: string,
  derivative: "original" | "thumbnail",
): Promise<{ bytes: Buffer; contentType: string; filename: string | null }> {
  const result = await client.query<{
    tenant_id: string;
    business_id: string;
    bucket: string;
    object_key: string;
    content_type: string;
    original_filename: string | null;
    thumbnail_bucket: string | null;
    thumbnail_key: string | null;
    thumbnail_content_type: string | null;
  }>(
    `SELECT media.tenant_id, media.business_id, media.bucket, media.object_key,
            media.content_type, media.original_filename,
            derivative.bucket AS thumbnail_bucket,
            derivative.object_key AS thumbnail_key,
            derivative.content_type AS thumbnail_content_type
       FROM moments_media AS media
       LEFT JOIN moments_media_derivatives AS derivative
         ON derivative.media_id = media.id AND derivative.kind = 'thumbnail'
      WHERE media.tenant_id = bomi.current_tenant_id()
        AND media.id = $1::uuid`,
    [mediaId],
  );
  const row = result.rows[0];
  if (!row) throw new ApiException(404, "media_not_found", "Media was not found.");
  await requireAnyMomentsPermission(client, ALL_MOMENTS_READ_PERMISSIONS, row.business_id);
  const useThumbnail = derivative === "thumbnail" && row.thumbnail_bucket && row.thumbnail_key;
  const bucket = useThumbnail ? row.thumbnail_bucket! : row.bucket;
  const objectKey = useThumbnail ? row.thumbnail_key! : row.object_key;
  const contentType = useThumbnail ? (row.thumbnail_content_type ?? "image/jpeg") : row.content_type;
  const bytes = await getMomentsObjectBytes({ bucket, objectKey, tenantId: row.tenant_id });
  return { bytes, contentType, filename: row.original_filename };
}

// ---------------------------------------------------------------------------
// Public guest upload and gallery APIs (token/slug scoped; no BOMI account)
// ---------------------------------------------------------------------------

function validateGuestToken(token: string): void {
  if (!MOMENTS_UPLOAD_TOKEN_PATTERN.test(token)) {
    throw new ApiException(404, "upload_link_unavailable", "This upload link is no longer available.");
  }
}

async function checkRateLimit(
  client: SessionQueryClient,
  bucket: string,
  maxHits: number,
  windowSeconds: number,
): Promise<void> {
  const result = await client.query<{ allowed: boolean }>(
    "SELECT bomi.moments_rate_limit_hit($1, $2, $3) AS allowed",
    [bucket, maxHits, windowSeconds],
  );
  if (result.rows[0]?.allowed !== true) {
    throw new ApiException(429, "rate_limited", "Too many upload requests. Please wait a moment and try again.");
  }
}

interface PublicUploadContextRow {
  [key: string]: unknown;
  tenant_id: string;
  business_id: string;
  installation_id: string;
  event_id: string;
  upload_grant_id: string;
  event_name: string;
  celebrant_or_organizer: string;
  event_date: unknown;
  start_time: unknown;
  end_time: unknown;
  category_label: string;
  grant_expires_at: unknown;
  upload_max_bytes: string | number;
  allowed_image_types: string[];
  retention_days: number;
}

async function loadPublicUploadContext(
  client: SessionQueryClient,
  tokenHash: string,
): Promise<PublicUploadContextRow> {
  const result = await client.query<PublicUploadContextRow>(
    `SELECT * FROM bomi.moments_public_upload_context($1)`,
    [tokenHash],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiException(404, "upload_link_unavailable", "This upload link is no longer available.");
  }
  return row;
}

export async function getPublicUploadContext(
  client: SessionQueryClient,
  token: string,
  clientKey: string,
): Promise<MomentsPublicUploadContext> {
  validateGuestToken(token);
  const tokenHash = hashMomentsToken(token);
  await checkRateLimit(client, `moments:context:${tokenHash}`, 120, 300);
  await checkRateLimit(client, `moments:context:ip:${clientKey}`, 240, 300);
  const context = await loadPublicUploadContext(client, tokenHash);
  return {
    eventName: context.event_name,
    celebrantOrOrganizer: context.celebrant_or_organizer,
    eventDate: isoRequired(context.event_date),
    startTime: timeString(context.start_time),
    endTime: timeString(context.end_time),
    categoryLabel: context.category_label,
    expiresAt: isoRequired(context.grant_expires_at),
    uploadMaxBytes: Number(context.upload_max_bytes),
    allowedImageTypes: context.allowed_image_types,
    retentionDays: Number(context.retention_days),
  };
}

export async function createPublicUploadSession(
  client: SessionQueryClient,
  token: string,
  input: MomentsPublicUploadIntentInput,
  clientKey: string,
): Promise<MomentsPublicUploadSession> {
  validateGuestToken(token);
  const tokenHash = hashMomentsToken(token);
  await checkRateLimit(client, `moments:intent:${tokenHash}`, 60, 600);
  await checkRateLimit(client, `moments:intent:ip:${clientKey}`, 120, 600);
  const storage = momentsBucketConfiguration();
  if (!storage.configured) {
    throw new ApiException(503, "moments_storage_not_configured", "Private photo storage is not configured.");
  }
  const sessionId = randomUUID();
  let row: {
    session_id: string;
    tenant_id: string;
    business_id: string;
    installation_id: string;
    event_id: string;
    upload_grant_id: string;
    bucket: string;
    object_key: string;
    content_type: string;
    byte_size: string | number;
    expires_at: unknown;
    status: string;
    replay: boolean;
    media_id: string | null;
    public_reference: string | null;
  };
  try {
    const result = await client.query<typeof row>(
      `SELECT * FROM bomi.moments_public_create_upload_session($1, $2::uuid, $3, $4, $5, $6::bigint, $7)`,
      [
        tokenHash,
        sessionId,
        storage.bucket,
        input.idempotencyKey,
        input.contentType,
        input.byteSize,
        input.filename,
      ],
    );
    row = result.rows[0]!;
    if (!row) throw new ApiException(503, "upload_session_not_created", "The upload could not be prepared.");
  } catch (error) {
    mapPgError(error, "The upload request is not valid.");
  }
  if (row.status === "completed" || row.media_id) {
    return {
      uploadSessionId: row.session_id,
      expiresAt: isoRequired(row.expires_at),
      completed: true,
      duplicate: row.replay,
    };
  }
  const upload = await createMomentsUploadIntent({
    tenantId: row.tenant_id,
    objectKey: row.object_key,
    contentType: row.content_type,
    byteSize: Number(row.byte_size),
    expiresInSeconds: 300,
  });
  return {
    uploadSessionId: row.session_id,
    upload: {
      url: upload.url,
      method: upload.method,
      headers: upload.headers,
      expiresInSeconds: upload.expiresInSeconds,
    },
    expiresAt: isoRequired(row.expires_at),
    completed: false,
    duplicate: row.replay,
  };
}

async function failUploadSession(
  client: SessionQueryClient,
  tokenHash: string,
  sessionId: string,
  reason: string,
): Promise<void> {
  try {
    await client.query(
      "SELECT bomi.moments_public_fail_upload_session($1, $2::uuid, $3)",
      [tokenHash, sessionId, reason],
    );
  } catch {
    // Failure marking must not mask the original verification error.
  }
}

export type CompletePublicUploadOutcome =
  | { ok: true; success: true; duplicate: boolean; status: "pending_moderation" }
  | { ok: false; error: ApiException };

export async function completePublicUpload(
  client: SessionQueryClient,
  token: string,
  sessionId: string,
  input: MomentsPublicCompleteInput,
  clientKey: string,
): Promise<CompletePublicUploadOutcome> {
  validateGuestToken(token);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId)) {
    throw new ApiException(400, "validation_failed", "Upload session is not valid.");
  }
  const tokenHash = hashMomentsToken(token);
  await checkRateLimit(client, `moments:complete:${tokenHash}`, 60, 600);
  await checkRateLimit(client, `moments:complete:ip:${clientKey}`, 120, 600);
  const context = await loadPublicUploadContext(client, tokenHash);
  const sessionResult = await client.query<{
    session_id: string;
    tenant_id: string;
    business_id: string;
    installation_id: string;
    event_id: string;
    upload_grant_id: string;
    bucket: string;
    object_key: string;
    content_type: string;
    byte_size: string | number;
    original_filename: string | null;
    status: string;
    expires_at: unknown;
    media_id: string | null;
    public_reference: string | null;
  }>(`SELECT * FROM bomi.moments_public_get_upload_session($1, $2::uuid)`, [
    tokenHash,
    sessionId,
  ]);
  const session = sessionResult.rows[0];
  if (
    !session ||
    session.tenant_id !== context.tenant_id ||
    session.event_id !== context.event_id ||
    session.upload_grant_id !== context.upload_grant_id
  ) {
    throw new ApiException(404, "upload_session_unavailable", "This upload session is no longer available.");
  }
  if (session.status === "completed") {
    return { ok: true, success: true, duplicate: true, status: "pending_moderation" };
  }
  if (session.status !== "pending") {
    throw new ApiException(409, "upload_session_unavailable", "This upload session is no longer available.");
  }
  if (new Date(isoRequired(session.expires_at)).getTime() <= Date.now()) {
    throw new ApiException(409, "upload_session_expired", "This upload session has expired. Please choose the photo again.");
  }
  const metadata = await getMomentsObjectMetadata({
    bucket: session.bucket,
    objectKey: session.object_key,
    tenantId: session.tenant_id,
  });
  if (metadata.contentLength !== Number(session.byte_size)) {
    await failUploadSession(client, tokenHash, sessionId, "size_mismatch");
    return {
      ok: false,
      error: new ApiException(400, "upload_verification_failed", "The uploaded photo size could not be verified."),
    };
  }
  if (
    metadata.contentType &&
    metadata.contentType.trim().toLowerCase().split(";")[0] !== session.content_type
  ) {
    await failUploadSession(client, tokenHash, sessionId, "content_type_mismatch");
    return {
      ok: false,
      error: new ApiException(400, "upload_verification_failed", "The uploaded photo type could not be verified."),
    };
  }
  const bytes = await getMomentsObjectBytes({
    bucket: session.bucket,
    objectKey: session.object_key,
    tenantId: session.tenant_id,
  });
  const checksum = createHash("sha256").update(bytes).digest("hex");
  if (input.checksumSha256 && input.checksumSha256 !== checksum) {
    await failUploadSession(client, tokenHash, sessionId, "checksum_mismatch");
    return {
      ok: false,
      error: new ApiException(400, "upload_checksum_mismatch", "The uploaded photo did not arrive intact."),
    };
  }
  let validated: Awaited<ReturnType<typeof validateAndDeriveMomentsImage>>;
  try {
    validated = await validateAndDeriveMomentsImage(bytes, session.content_type);
  } catch (error) {
    await failUploadSession(client, tokenHash, sessionId, "invalid_image");
    return {
      ok: false,
      error:
        error instanceof ApiException
          ? error
          : new ApiException(400, "upload_invalid_type", "The uploaded file is not a valid supported image."),
    };
  }
  const derivativeKey = momentsDerivativeKey(session.object_key);
  const derivative = await putMomentsDerivative({
    tenantId: session.tenant_id,
    bucket: session.bucket,
    objectKey: derivativeKey,
    bytes: validated.thumbnail.bytes,
    contentType: validated.thumbnail.contentType,
  });
  try {
    const finalized = await client.query<{
      media_id: string;
      public_reference: string;
      moderation_status: string;
      duplicate: boolean;
    }>(
      `SELECT * FROM bomi.moments_public_finalize_upload(
         $1, $2::uuid, $3, $4::bigint, $5, $6, $7, $8, $9, $10, $11::bigint, $12, $13
       )`,
      [
        tokenHash,
        sessionId,
        validated.contentType,
        bytes.length,
        input.checksumSha256 ?? checksum,
        validated.width,
        validated.height,
        derivative.bucket,
        derivative.objectKey,
        validated.thumbnail.contentType,
        validated.thumbnail.bytes.length,
        validated.thumbnail.width,
        validated.thumbnail.height,
      ],
    );
    if (!finalized.rows[0]) {
      throw new ApiException(503, "upload_finalize_failed", "The uploaded photo could not be recorded.");
    }
    return {
      ok: true,
      success: true,
      duplicate: finalized.rows[0].duplicate === true,
      status: "pending_moderation",
    };
  } catch (error) {
    try {
      await deleteMomentsObject({
        bucket: derivative.bucket,
        objectKey: derivative.objectKey,
        tenantId: session.tenant_id,
      });
    } catch {
      // Orphaned derivative cleanup is retried by operational tooling; the original error stands.
    }
    mapPgError(error, "The uploaded photo could not be recorded.");
  }
}

function validateGallerySlug(slug: string): void {
  if (!/^[a-z0-9][a-z0-9-]{1,80}$/.test(slug)) {
    throw new ApiException(404, "gallery_not_found", "Gallery was not found.");
  }
}

export async function getPublicGallery(
  client: SessionQueryClient,
  slug: string,
): Promise<MomentsPublicGallery> {
  validateGallerySlug(slug);
  const eventResult = await client.query<{
    name: string;
    celebrant_or_organizer: string;
    event_date: unknown;
    start_time: unknown;
    end_time: unknown;
    description: string | null;
    category_label: string;
  }>("SELECT * FROM bomi.moments_public_gallery($1)", [slug]);
  const event = eventResult.rows[0];
  if (!event) throw new ApiException(404, "gallery_not_found", "Gallery was not found.");
  const mediaResult = await client.query<{
    media_reference: string;
    content_type: string;
    width: number | null;
    height: number | null;
    byte_size: string | number;
    uploaded_at: unknown;
    has_thumbnail: boolean;
  }>("SELECT * FROM bomi.moments_public_gallery_media($1)", [slug]);
  const basePath = `/api/v1/moments/public/galleries/${encodeURIComponent(slug)}/media`;
  return {
    event: {
      name: event.name,
      celebrantOrOrganizer: event.celebrant_or_organizer,
      eventDate: isoRequired(event.event_date),
      startTime: timeString(event.start_time),
      endTime: timeString(event.end_time),
      description: event.description,
      categoryLabel: event.category_label,
    },
    media: mediaResult.rows.map((row) => ({
      reference: row.media_reference,
      contentType: row.content_type,
      width: row.width,
      height: row.height,
      byteSize: Number(row.byte_size),
      uploadedAt: isoRequired(row.uploaded_at),
      thumbnailUrl: `${basePath}/${encodeURIComponent(row.media_reference)}/content?derivative=thumbnail`,
      contentUrl: `${basePath}/${encodeURIComponent(row.media_reference)}/content?derivative=original`,
    })),
  };
}

export async function getPublicGalleryMedia(
  client: SessionQueryClient,
  slug: string,
  reference: string,
  derivative: "original" | "thumbnail",
): Promise<{ bytes: Buffer; contentType: string }> {
  validateGallerySlug(slug);
  if (!/^MOM-[A-F0-9]{10}$/.test(reference)) {
    throw new ApiException(404, "media_not_found", "Media was not found.");
  }
  const result = await client.query<{ bucket: string; object_key: string; content_type: string }>(
    "SELECT * FROM bomi.moments_public_gallery_media_object($1, $2, $3)",
    [slug, reference, derivative],
  );
  const row = result.rows[0];
  if (!row) throw new ApiException(404, "media_not_found", "Media was not found.");
  const bytes = await getMomentsObjectBytes({
    bucket: row.bucket,
    objectKey: row.object_key,
    tenantId: bucketTenantPrefix(row.object_key),
  });
  return { bytes, contentType: row.content_type };
}

function bucketTenantPrefix(objectKey: string): string {
  return objectKey.split("/")[0] ?? "";
}

export function momentsPublicObjectKeyTenant(objectKey: string): string {
  return bucketTenantPrefix(objectKey);
}

export function currentTenantIdHelper(client: SessionQueryClient): Promise<string> {
  return currentTenantId(client);
}

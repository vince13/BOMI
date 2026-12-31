import { createHash, randomBytes } from "node:crypto";
import type {
  RecruitmentApplicationAssignInput,
  RecruitmentApplicationNoteInput,
  RecruitmentApplicationStageInput,
  RecruitmentBusinessSettingsUpdateInput,
  RecruitmentCvUploadInput,
  RecruitmentHireConfirmInput,
  RecruitmentOpeningCreateInput,
  RecruitmentOpeningUpdateInput,
  RecruitmentPublicApplicationInput,
} from "@bomi/validation";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  requirePermission,
  type PermissionScopeType,
} from "../../organisation/application/require-permission";
import {
  assertRecruitmentBusinessWithinOperatingContext,
  resolveRecruitmentBusinessFilter,
} from "./recruitment-operating-context";
import { assertScopeWithinOperatingBusiness } from "../../organisation/application/operating-context-enforcement";
import { onboardStaffMember } from "../../workforce/application/staff-onboarding";
import {
  applicationFingerprint,
  asStringList,
  assertCvContent,
  canTransitionStage,
  isRecruitmentStage,
  normalizeEmail,
  overviewCounts,
  privateRecruitmentObjectKey,
  publicOpeningView,
  sanitizeCvFileName,
  stageRequiresReason,
  type RecruitmentStage,
} from "./recruitment-domain";
import {
  createPrivateRecruitmentDownload,
  deletePrivateRecruitmentObject,
  putPrivateRecruitmentObject,
} from "./recruitment-storage";

type RecruitmentBusinessSettingsRow = {
  business_id: string;
  public_intake_enabled: boolean;
  test_intake_enabled: boolean;
  privacy_notice_version: string;
  updated_at: string | null;
};

function envPublicIngressForcedOn(): boolean {
  return process.env.BOMI_RECRUITMENT_PUBLIC_INGRESS === "1";
}

function envPublicIngressForcedOff(): boolean {
  return process.env.BOMI_RECRUITMENT_PUBLIC_INGRESS === "0";
}

function envTestIngressEnabled(): boolean {
  return process.env.BOMI_RECRUITMENT_TEST_INGRESS === "1";
}

function defaultPrivacyNoticeVersion(): string {
  return process.env.BOMI_RECRUITMENT_PRIVACY_NOTICE_VERSION?.trim() || "1.0";
}

async function loadBusinessSettingsRow(
  client: SessionQueryClient,
  businessId: string,
): Promise<RecruitmentBusinessSettingsRow | null> {
  const result = await client.query<RecruitmentBusinessSettingsRow>(
    `SELECT business_id::text, public_intake_enabled, test_intake_enabled,
            privacy_notice_version, updated_at::text
       FROM recruitment_business_settings
      WHERE tenant_id = bomi.current_tenant_id()
        AND business_id = $1::uuid
      LIMIT 1`,
    [businessId],
  );
  return result.rows[0] ?? null;
}

async function publicIntakeEnabled(
  client: SessionQueryClient,
  businessId: string,
): Promise<boolean> {
  if (envPublicIngressForcedOff()) return false;
  if (envPublicIngressForcedOn()) return true;
  const row = await loadBusinessSettingsRow(client, businessId);
  return row?.public_intake_enabled === true;
}

async function testIntakeEnabled(
  client: SessionQueryClient,
  businessId: string,
): Promise<boolean> {
  if (envTestIngressEnabled()) return true;
  const row = await loadBusinessSettingsRow(client, businessId);
  return row?.test_intake_enabled === true;
}

async function expectedPrivacyNoticeVersion(
  client: SessionQueryClient,
  businessId: string,
): Promise<string> {
  const row = await loadBusinessSettingsRow(client, businessId);
  const fromSettings = row?.privacy_notice_version?.trim();
  if (fromSettings) return fromSettings;
  return defaultPrivacyNoticeVersion();
}

async function requireApplicationIntake(
  client: SessionQueryClient,
  businessId: string,
  testIntake: boolean,
): Promise<void> {
  if (await publicIntakeEnabled(client, businessId)) return;
  if (testIntake && (await testIntakeEnabled(client, businessId))) return;
  throw new ApiException(
    503,
    "recruitment_ingress_disabled",
    "Recruitment application intake is not enabled.",
  );
}

export async function getRecruitmentSettings(client: SessionQueryClient, businessId: string) {
  await assertRecruitmentBusinessWithinOperatingContext(client, businessId);
  await requireRecruitment(client, "recruitment.read", "business", businessId);
  const row = await loadBusinessSettingsRow(client, businessId);
  const publicIntake = await publicIntakeEnabled(client, businessId);
  const testIntake = await testIntakeEnabled(client, businessId);
  return {
    businessId,
    publicIntakeEnabled: publicIntake,
    testIntakeEnabled: testIntake,
    privacyNoticeVersion: row?.privacy_notice_version ?? defaultPrivacyNoticeVersion(),
    envPublicIngressForcedOn: envPublicIngressForcedOn(),
    envPublicIngressForcedOff: envPublicIngressForcedOff(),
    updatedAt: row?.updated_at ?? null,
  };
}

export async function updateRecruitmentSettings(
  client: SessionQueryClient,
  input: RecruitmentBusinessSettingsUpdateInput,
) {
  await assertRecruitmentBusinessWithinOperatingContext(client, input.businessId);
  await requireRecruitment(client, "recruitment.manage", "business", input.businessId);
  if (envPublicIngressForcedOff() && input.publicIntakeEnabled === true) {
    throw new ApiException(
      403,
      "recruitment_intake_locked",
      "Public application intake is disabled by platform configuration.",
    );
  }
  const existing = await loadBusinessSettingsRow(client, input.businessId);
  const publicIntake = input.publicIntakeEnabled ?? existing?.public_intake_enabled ?? false;
  const testIntake = input.testIntakeEnabled ?? existing?.test_intake_enabled ?? false;
  const privacyNoticeVersion =
    input.privacyNoticeVersion?.trim() ??
    existing?.privacy_notice_version ??
    defaultPrivacyNoticeVersion();
  if (publicIntake && testIntake) {
    throw new ApiException(
      400,
      "validation_failed",
      "Turn off owner-test intake before enabling public applications.",
    );
  }
  const result = await client.query(
    `INSERT INTO recruitment_business_settings (
       tenant_id, business_id, public_intake_enabled, test_intake_enabled,
       privacy_notice_version, updated_by, updated_at
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, $2, $3, $4, bomi.current_user_account_id(), now()
     )
     ON CONFLICT (tenant_id, business_id) DO UPDATE
       SET public_intake_enabled = EXCLUDED.public_intake_enabled,
           test_intake_enabled = EXCLUDED.test_intake_enabled,
           privacy_notice_version = EXCLUDED.privacy_notice_version,
           updated_by = bomi.current_user_account_id(),
           updated_at = now()
     RETURNING business_id::text, public_intake_enabled, test_intake_enabled,
               privacy_notice_version, updated_at::text`,
    [input.businessId, publicIntake, testIntake, privacyNoticeVersion],
  );
  const row = result.rows[0] as RecruitmentBusinessSettingsRow;
  return {
    businessId: input.businessId,
    publicIntakeEnabled: row.public_intake_enabled,
    testIntakeEnabled: row.test_intake_enabled,
    privacyNoticeVersion: row.privacy_notice_version,
    envPublicIngressForcedOn: envPublicIngressForcedOn(),
    envPublicIngressForcedOff: envPublicIngressForcedOff(),
    updatedAt: row.updated_at,
  };
}

async function requireRecruitment(
  client: SessionQueryClient,
  permissionCode: "recruitment.read" | "recruitment.manage" | "recruitment.hire",
  scopeType: string,
  scopeId: string,
): Promise<void> {
  await requirePermission(client, {
    table: "recruitment_permission_grants",
    permissionCode,
    scopeType: scopeType as PermissionScopeType,
    scopeId,
  });
}

function asStage(value: unknown): RecruitmentStage {
  const stage = String(value ?? "");
  if (!isRecruitmentStage(stage)) {
    throw new ApiException(400, "validation_failed", "Recruitment stage is not recognised.");
  }
  return stage;
}

function requestFingerprint(input: RecruitmentPublicApplicationInput): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function publicReference(): string {
  return `APP-${randomBytes(6).toString("hex").toUpperCase()}`;
}

async function storefrontBusiness(
  client: SessionQueryClient,
): Promise<{ tenantId: string; storefrontId: string; businessId: string }> {
  // Storefront sessions cannot SELECT unpublished commerce_storefronts rows.
  // Careers must still resolve the bound business while the catalogue stays unpublished.
  const result = await client.query<{
    tenant_id: string | null;
    storefront_id: string | null;
    business_id: string | null;
  }>(
    `SELECT bomi.current_tenant_id()::text AS tenant_id,
            bomi.current_storefront_id()::text AS storefront_id,
            bomi.storefront_business_id(bomi.current_storefront_id())::text AS business_id`,
  );
  const row = result.rows[0];
  if (!row?.tenant_id || !row.storefront_id || !row.business_id) {
    throw new ApiException(403, "storefront_not_found", "Storefront is not available.");
  }
  return { tenantId: row.tenant_id, storefrontId: row.storefront_id, businessId: row.business_id };
}

type PublishedOpeningRow = {
  slug: string;
  title: string;
  department_label: string;
  employment_type: string | null;
  work_pattern: string | null;
  location_label: string | null;
  summary: string;
  description: string | null;
  about_role: string | null;
  responsibilities: unknown;
  requirements: unknown;
  nice_to_have: unknown;
  reports_to: string | null;
  openings_count: number;
  salary_label: string | null;
  skills: unknown;
  experience_requirements: unknown;
  application_deadline: string | null;
  published_at: string | null;
};

function mapPublishedOpening(row: PublishedOpeningRow) {
  return publicOpeningView({
    slug: row.slug,
    title: row.title,
    departmentLabel: row.department_label,
    employmentType: row.employment_type,
    workPattern: row.work_pattern,
    locationLabel: row.location_label,
    summary: row.summary,
    description: row.description,
    aboutRole: row.about_role,
    responsibilities: row.responsibilities,
    requirements: row.requirements,
    niceToHave: row.nice_to_have,
    reportsTo: row.reports_to,
    openingsCount: row.openings_count,
    salaryLabel: row.salary_label,
    skills: row.skills,
    experienceRequirements: row.experience_requirements,
    applicationDeadline: row.application_deadline,
    publishedAt: row.published_at,
  });
}

const PUBLISHED_OPENING_COLUMNS = `slug, title, department_label, employment_type, work_pattern, location_label,
            summary, description, about_role, responsibilities, requirements, nice_to_have, reports_to, openings_count,
            salary_label, skills, experience_requirements, application_deadline::text, published_at::text`;

const PUBLIC_OPENING_FILTER = `status = 'published'
        AND (application_deadline IS NULL OR application_deadline >= CURRENT_DATE)`;

export async function publicRecruitmentStatus(client: SessionQueryClient) {
  const storefront = await storefrontBusiness(client);
  const openings = await listPublishedOpenings(client);
  const publicIntake = await publicIntakeEnabled(client, storefront.businessId);
  const controlledTest = await testIntakeEnabled(client, storefront.businessId);
  return {
    intakeEnabled: publicIntake,
    testIntakeEnabled: controlledTest && !publicIntake,
    privacyNoticeVersion: await expectedPrivacyNoticeVersion(client, storefront.businessId),
    publishedCount: openings.length,
  };
}

export async function listPublishedOpenings(client: SessionQueryClient) {
  const storefront = await storefrontBusiness(client);
  const result = await client.query<PublishedOpeningRow>(
    `SELECT ${PUBLISHED_OPENING_COLUMNS}
       FROM recruitment_openings
      WHERE tenant_id = bomi.current_tenant_id()
        AND business_id = $1::uuid
        AND ${PUBLIC_OPENING_FILTER}
        AND (storefront_id IS NULL OR storefront_id = $2::uuid)
      ORDER BY title, slug`,
    [storefront.businessId, storefront.storefrontId],
  );
  return result.rows.map(mapPublishedOpening);
}

export async function getPublishedOpening(client: SessionQueryClient, slug: string) {
  const storefront = await storefrontBusiness(client);
  const result = await client.query<PublishedOpeningRow>(
    `SELECT ${PUBLISHED_OPENING_COLUMNS}
       FROM recruitment_openings
      WHERE tenant_id = bomi.current_tenant_id()
        AND business_id = $1::uuid
        AND slug = $2
        AND ${PUBLIC_OPENING_FILTER}
        AND (storefront_id IS NULL OR storefront_id = $3::uuid)
      LIMIT 1`,
    [storefront.businessId, slug, storefront.storefrontId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiException(404, "opening_not_found", "This opening is not published.");
  }
  return mapPublishedOpening(row);
}

export async function submitPublicApplication(
  client: SessionQueryClient,
  input: RecruitmentPublicApplicationInput,
  idempotencyKey: string,
) {
  const testIntake = input.testIntake === true;
  const storefront = await storefrontBusiness(client);
  await requireApplicationIntake(client, storefront.businessId, testIntake);
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    throw new ApiException(400, "idempotency_key_required", "A valid idempotency key is required.");
  }
  const configuredNoticeVersion = await expectedPrivacyNoticeVersion(client, storefront.businessId);
  const recordedNoticeVersion =
    input.privacyNoticeVersion?.trim() || configuredNoticeVersion;
  const fingerprint = requestFingerprint(input);

  const existingKey = await client.query<{
    public_reference: string;
    request_fingerprint: string | null;
  }>(
    `SELECT public_reference, request_fingerprint
       FROM recruitment_applications
      WHERE tenant_id = bomi.current_tenant_id()
        AND storefront_id = $1::uuid
        AND idempotency_key = $2
      LIMIT 1`,
    [storefront.storefrontId, idempotencyKey],
  );
  if (existingKey.rows[0]) {
    if (existingKey.rows[0].request_fingerprint !== fingerprint) {
      throw new ApiException(409, "idempotency_conflict", "This submission key was already used.");
    }
    return { reference: existingKey.rows[0].public_reference, duplicate: false, replayed: true };
  }

  const opening = await client.query<{ id: string; slug: string }>(
    `SELECT id::text, slug
       FROM recruitment_openings
      WHERE tenant_id = bomi.current_tenant_id()
        AND business_id = $1::uuid
        AND slug = $2
        AND ${PUBLIC_OPENING_FILTER}
        AND (storefront_id IS NULL OR storefront_id = $3::uuid)
      LIMIT 1`,
    [storefront.businessId, input.openingSlug, storefront.storefrontId],
  );
  if (!opening.rows[0]) {
    throw new ApiException(400, "opening_not_found", "Choose a published opening.");
  }

  const duplicateKey = applicationFingerprint({
    businessId: storefront.businessId,
    openingSlug: opening.rows[0].slug,
    email: input.email,
  });
  const duplicate = await client.query<{ public_reference: string }>(
    `SELECT public_reference
       FROM recruitment_applications
      WHERE tenant_id = bomi.current_tenant_id()
        AND fingerprint = $1
        AND stage NOT IN ('rejected', 'withdrawn')
      LIMIT 1`,
    [duplicateKey],
  );
  if (duplicate.rows[0]) {
    throw new ApiException(
      409,
      "duplicate_application",
      "An application for this opening is already on file for this email.",
    );
  }

  const reference = publicReference();
  const inserted = await client.query<{ id: string; public_reference: string }>(
    `INSERT INTO recruitment_applications (
       tenant_id, business_id, storefront_id, opening_id, public_reference, stage,
       full_name, email, email_normalized, phone, location, experience, availability,
       "current_role", portfolio_url, message, consent_recorded, privacy_notice_version,
       consent_recorded_at, consent_evidence, is_test,
       fingerprint, idempotency_key, request_fingerprint, scope_type, scope_id
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, 'new',
       $5, $6, $7, $8, $9, $10, $11,
       $12, $13, $14, $15, $16,
       now(), $17::jsonb, $18,
       $19, $20, $21, 'business', $1::uuid
     )
     RETURNING id::text, public_reference`,
    [
      storefront.businessId,
      storefront.storefrontId,
      opening.rows[0].id,
      reference,
      input.fullName,
      input.email.trim(),
      normalizeEmail(input.email),
      input.phone,
      input.location,
      input.experience,
      input.availability,
      input.currentRole ?? null,
      input.portfolioUrl ?? null,
      input.message,
      input.consent === true,
      recordedNoticeVersion,
      JSON.stringify({
        source: "dsams-careers-form",
        noticeVersion: recordedNoticeVersion,
        accepted: input.consent === true,
        optionalConsentPath: true,
        testIntake,
      }),
      testIntake,
      duplicateKey,
      idempotencyKey,
      fingerprint,
    ],
  );
  const application = inserted.rows[0];
  if (!application) {
    throw new ApiException(503, "application_not_recorded", "The application could not be recorded.");
  }
  await client.query(
    `INSERT INTO recruitment_application_events (
       tenant_id, application_id, event_type, to_stage, payload
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, 'submitted', 'new', $2::jsonb
     )`,
    [
      application.id,
      JSON.stringify({
        reference: application.public_reference,
        privacyNoticeVersion: input.privacyNoticeVersion,
        testIntake,
      }),
    ],
  );
  return { reference: application.public_reference, duplicate: false, replayed: false };
}

const OPENING_LIST_SELECT = `
  SELECT opening.*,
         opening.application_deadline::text AS application_deadline,
         opening.published_at::text AS published_at,
         COALESCE(counts.application_count, 0)::int AS application_count
    FROM recruitment_openings AS opening
    LEFT JOIN (
      SELECT opening_id, count(*)::int AS application_count
        FROM recruitment_applications
       WHERE tenant_id = bomi.current_tenant_id()
       GROUP BY opening_id
    ) AS counts ON counts.opening_id = opening.id
`;

async function recordOpeningEvent(
  client: SessionQueryClient,
  openingId: string,
  eventType: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await client.query(
    `INSERT INTO recruitment_opening_events (
       tenant_id, opening_id, actor_user_account_id, event_type, payload
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, bomi.current_user_account_id(), $2, $3::jsonb
     )`,
    [openingId, eventType, JSON.stringify(payload)],
  );
}

function publicationEventType(previous: string, next: string): string {
  if (previous === next) return "updated";
  if (next === "published") return previous === "draft" || previous === "archived" ? "published" : "reopened";
  if (next === "paused") return "paused";
  if (next === "closed") return "closed";
  if (next === "archived") return "archived";
  if (next === "draft") return "unpublished";
  return "updated";
}

export async function listOpenings(client: SessionQueryClient, businessId?: string) {
  const filterBusinessId = await resolveRecruitmentBusinessFilter(client, businessId);
  if (filterBusinessId) {
    await requireRecruitment(client, "recruitment.read", "business", filterBusinessId);
  }
  const result = await client.query(
    `${OPENING_LIST_SELECT}
      WHERE opening.tenant_id = bomi.current_tenant_id()
        AND ($1::uuid IS NULL OR opening.business_id = $1::uuid)
      ORDER BY opening.created_at DESC, opening.id`,
    [filterBusinessId ?? null],
  );
  return result.rows;
}

export async function getOpening(client: SessionQueryClient, openingId: string) {
  const result = await client.query(
    `${OPENING_LIST_SELECT}
      WHERE opening.tenant_id = bomi.current_tenant_id()
        AND opening.id = $1::uuid
      LIMIT 1`,
    [openingId],
  );
  const opening = result.rows[0] as
    | { id: string; business_id: string; scope_type: string; scope_id: string }
    | undefined;
  if (!opening) {
    throw new ApiException(404, "not_found", "Opening was not found.");
  }
  await assertRecruitmentBusinessWithinOperatingContext(client, opening.business_id);
  await requireRecruitment(client, "recruitment.read", opening.scope_type, opening.scope_id);
  return opening;
}

export async function listOpeningEvents(client: SessionQueryClient, openingId: string) {
  const opening = await getOpening(client, openingId);
  const result = await client.query(
    `SELECT event.id::text, event.event_type, event.payload, event.created_at::text,
            event.actor_user_account_id::text,
            actor.legal_name AS actor_display_name
       FROM recruitment_opening_events AS event
       LEFT JOIN workforce_members AS actor
         ON actor.tenant_id = event.tenant_id
        AND actor.user_account_id = event.actor_user_account_id
      WHERE event.tenant_id = bomi.current_tenant_id()
        AND event.opening_id = $1::uuid
      ORDER BY event.created_at DESC, event.id DESC`,
    [opening.id],
  );
  return result.rows;
}

export async function createOpening(client: SessionQueryClient, input: RecruitmentOpeningCreateInput) {
  await requireRecruitment(client, "recruitment.manage", "business", input.businessId);
  const inserted = await client.query(
    `INSERT INTO recruitment_openings (
       tenant_id, business_id, storefront_id, slug, title, department_label, employment_type,
       work_pattern, location_label, summary, description, about_role, responsibilities, requirements,
       nice_to_have, reports_to, openings_count, status,
       workforce_position_id, scope_type, scope_id, created_by, updated_by,
       salary_label, skills, experience_requirements, application_deadline
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, $6,
       $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb,
       $14::jsonb, $15, $16, 'draft',
       $17::uuid, 'business', $1::uuid, bomi.current_user_account_id(), bomi.current_user_account_id(),
       $18, $19::jsonb, $20::jsonb, $21::date
     )
     RETURNING *`,
    [
      input.businessId,
      input.storefrontId ?? null,
      input.slug,
      input.title,
      input.departmentLabel,
      input.employmentType ?? null,
      input.workPattern ?? null,
      input.locationLabel ?? null,
      input.summary,
      input.description ?? null,
      input.aboutRole ?? null,
      JSON.stringify(asStringList(input.responsibilities)),
      JSON.stringify(asStringList(input.requirements)),
      JSON.stringify(asStringList(input.niceToHave)),
      input.reportsTo ?? null,
      input.openingsCount,
      input.workforcePositionId ?? null,
      input.salaryLabel ?? null,
      JSON.stringify(asStringList(input.skills)),
      JSON.stringify(asStringList(input.experienceRequirements)),
      input.applicationDeadline ?? null,
    ],
  );
  const opening = inserted.rows[0] as { id: string; slug: string };
  await recordOpeningEvent(client, opening.id, "created", { slug: opening.slug, status: "draft" });
  return inserted.rows[0];
}

export async function updateOpening(
  client: SessionQueryClient,
  openingId: string,
  input: RecruitmentOpeningUpdateInput,
) {
  const current = await client.query<{
    business_id: string;
    scope_type: string;
    scope_id: string;
    status: string;
    slug: string;
  }>(
    `SELECT business_id::text, scope_type, scope_id::text, status, slug
       FROM recruitment_openings WHERE id = $1::uuid`,
    [openingId],
  );
  if (!current.rows[0]) {
    throw new ApiException(404, "not_found", "Opening was not found.");
  }
  await requireRecruitment(
    client,
    "recruitment.manage",
    current.rows[0].scope_type,
    current.rows[0].scope_id,
  );
  const nextStatus = input.status ?? current.rows[0].status;
  const updated = await client.query(
    `UPDATE recruitment_openings
        SET slug = COALESCE($2, slug),
            title = COALESCE($3, title),
            department_label = COALESCE($4, department_label),
            employment_type = COALESCE($5, employment_type),
            work_pattern = COALESCE($6, work_pattern),
            location_label = COALESCE($7, location_label),
            summary = COALESCE($8, summary),
            description = COALESCE($9, description),
            about_role = COALESCE($10, about_role),
            responsibilities = COALESCE($11::jsonb, responsibilities),
            requirements = COALESCE($12::jsonb, requirements),
            nice_to_have = COALESCE($13::jsonb, nice_to_have),
            reports_to = COALESCE($14, reports_to),
            openings_count = COALESCE($15, openings_count),
            status = COALESCE($16, status),
            workforce_position_id = COALESCE($17::uuid, workforce_position_id),
            salary_label = COALESCE($18, salary_label),
            skills = COALESCE($19::jsonb, skills),
            experience_requirements = COALESCE($20::jsonb, experience_requirements),
            application_deadline = CASE WHEN $21::boolean THEN $22::date ELSE application_deadline END,
            published_at = CASE
              WHEN $16 = 'published' AND status IS DISTINCT FROM 'published' THEN now()
              ELSE published_at
            END,
            updated_by = bomi.current_user_account_id(),
            updated_at = now()
      WHERE id = $1::uuid
      RETURNING *`,
    [
      openingId,
      input.slug ?? null,
      input.title ?? null,
      input.departmentLabel ?? null,
      input.employmentType ?? null,
      input.workPattern ?? null,
      input.locationLabel ?? null,
      input.summary ?? null,
      input.description ?? null,
      input.aboutRole ?? null,
      input.responsibilities ? JSON.stringify(asStringList(input.responsibilities)) : null,
      input.requirements ? JSON.stringify(asStringList(input.requirements)) : null,
      input.niceToHave ? JSON.stringify(asStringList(input.niceToHave)) : null,
      input.reportsTo ?? null,
      input.openingsCount ?? null,
      input.status ?? null,
      input.workforcePositionId ?? null,
      input.salaryLabel ?? null,
      input.skills ? JSON.stringify(asStringList(input.skills)) : null,
      input.experienceRequirements ? JSON.stringify(asStringList(input.experienceRequirements)) : null,
      input.applicationDeadline !== undefined,
      input.applicationDeadline ?? null,
    ],
  );
  const opening = updated.rows[0] as { slug: string; status: string; title: string };
  await recordOpeningEvent(client, openingId, publicationEventType(current.rows[0].status, nextStatus), {
    slug: opening.slug,
    previousStatus: current.rows[0].status,
    status: opening.status,
    title: opening.title,
  });
  return updated.rows[0];
}

export async function recruitmentOverview(client: SessionQueryClient, businessId?: string) {
  const filterBusinessId = await resolveRecruitmentBusinessFilter(client, businessId);
  if (filterBusinessId) {
    await requireRecruitment(client, "recruitment.read", "business", filterBusinessId);
  }
  const [stages, archived] = await Promise.all([
    client.query<{ stage: string }>(
      `SELECT stage FROM recruitment_applications
        WHERE tenant_id = bomi.current_tenant_id()
          AND archived_at IS NULL
          AND ($1::uuid IS NULL OR business_id = $1::uuid)`,
      [filterBusinessId ?? null],
    ),
    client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
         FROM recruitment_applications
        WHERE tenant_id = bomi.current_tenant_id()
          AND archived_at IS NOT NULL
          AND ($1::uuid IS NULL OR business_id = $1::uuid)`,
      [filterBusinessId ?? null],
    ),
  ]);
  return {
    ...overviewCounts(stages.rows.map((row) => row.stage)),
    archived: Number(archived.rows[0]?.count ?? 0),
  };
}

export async function listRecruitmentCollaborators(
  client: SessionQueryClient,
  scopeType: string,
  scopeId: string,
) {
  await assertScopeWithinOperatingBusiness(
    client,
    scopeType as PermissionScopeType,
    scopeId,
  );
  await requireRecruitment(client, "recruitment.read", scopeType, scopeId);
  const result = await client.query<{
    user_account_id: string;
    display_name: string | null;
    can_review: boolean;
    can_observe: boolean;
  }>(
    `SELECT grants.actor_user_account_id::text AS user_account_id,
            (
              SELECT member.legal_name
                FROM workforce_members AS member
               WHERE member.tenant_id = grants.tenant_id
                 AND member.user_account_id = grants.actor_user_account_id
                 AND member.status = 'active'
               ORDER BY member.updated_at DESC
               LIMIT 1
            ) AS display_name,
            BOOL_OR(permission.code IN ('recruitment.manage', 'recruitment.hire')) AS can_review,
            BOOL_OR(permission.code IN ('recruitment.read', 'recruitment.manage', 'recruitment.hire')) AS can_observe
       FROM recruitment_permission_grants AS grants
       JOIN permissions AS permission ON permission.id = grants.permission_id
      WHERE grants.tenant_id = bomi.current_tenant_id()
        AND grants.status = 'active'
        AND grants.scope_type = $1
        AND grants.scope_id = $2::uuid
        AND permission.code LIKE 'recruitment.%'
      GROUP BY grants.tenant_id, grants.actor_user_account_id
      ORDER BY display_name NULLS LAST, grants.actor_user_account_id`,
    [scopeType, scopeId],
  );
  return result.rows.map((row) => {
    const canReview = row.can_review === true;
    const canObserve = row.can_observe === true;
    let permission_summary = "Recruitment access";
    if (canReview && canObserve) permission_summary = "Can review and manage";
    else if (canObserve) permission_summary = "Can follow (read only)";
    return {
      user_account_id: row.user_account_id,
      display_name: String(row.display_name ?? "").trim() || "Unknown user",
      can_review: canReview,
      can_observe: canObserve,
      permission_summary,
    };
  });
}

export async function listApplications(
  client: SessionQueryClient,
  businessId?: string,
  options?: { archived?: boolean },
) {
  const filterBusinessId = await resolveRecruitmentBusinessFilter(client, businessId);
  if (filterBusinessId) {
    await requireRecruitment(client, "recruitment.read", "business", filterBusinessId);
  }
  const archivedView = options?.archived === true;
  const result = await client.query(
    `SELECT application.*, opening.title AS opening_title, opening.slug AS opening_slug,
            (
              SELECT string_agg(sub.display_name, ', ' ORDER BY sub.display_name)
                FROM (
                  SELECT COALESCE(
                    (
                      SELECT member.legal_name
                        FROM workforce_members AS member
                       WHERE member.tenant_id = reviewer.tenant_id
                         AND member.user_account_id = reviewer.user_account_id
                         AND member.status = 'active'
                       ORDER BY member.updated_at DESC
                       LIMIT 1
                    ),
                    'Unknown user'
                  ) AS display_name
                    FROM recruitment_application_participants AS reviewer
                   WHERE reviewer.tenant_id = application.tenant_id
                     AND reviewer.application_id = application.id
                     AND reviewer.participant_role = 'reviewer'
                ) AS sub
            ) AS reviewer_display_names,
            (
              SELECT COUNT(*)::int
                FROM recruitment_application_participants AS observer
               WHERE observer.tenant_id = application.tenant_id
                 AND observer.application_id = application.id
                 AND observer.participant_role = 'observer'
            ) AS observer_count
       FROM recruitment_applications AS application
       JOIN recruitment_openings AS opening
         ON opening.tenant_id = application.tenant_id
        AND opening.id = application.opening_id
      WHERE application.tenant_id = bomi.current_tenant_id()
        AND ($1::uuid IS NULL OR application.business_id = $1::uuid)
        AND (
          ($2::boolean AND application.archived_at IS NOT NULL)
          OR (NOT $2::boolean AND application.archived_at IS NULL)
        )
      ORDER BY
        CASE WHEN $2::boolean THEN application.archived_at END DESC NULLS LAST,
        application.submitted_at DESC,
        application.id`,
    [filterBusinessId ?? null, archivedView],
  );
  return result.rows;
}

export async function archiveApplication(client: SessionQueryClient, applicationId: string) {
  const application = await loadApplication(client, applicationId);
  await requireRecruitment(client, "recruitment.manage", application.scope_type, application.scope_id);
  const updated = await client.query(
    `UPDATE recruitment_applications
        SET archived_at = now(),
            archived_by = bomi.current_user_account_id(),
            updated_at = now()
      WHERE id = $1::uuid
        AND archived_at IS NULL
      RETURNING id::text`,
    [applicationId],
  );
  if (!updated.rows[0]) {
    return { applicationId, archived: true, replayed: true };
  }
  await client.query(
    `INSERT INTO recruitment_application_events (
       tenant_id, application_id, event_type, payload, actor_user_account_id
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, 'archived', '{}'::jsonb, bomi.current_user_account_id()
     )`,
    [applicationId],
  );
  return { applicationId, archived: true };
}

export async function unarchiveApplication(client: SessionQueryClient, applicationId: string) {
  const application = await loadApplication(client, applicationId);
  await requireRecruitment(client, "recruitment.manage", application.scope_type, application.scope_id);
  const updated = await client.query(
    `UPDATE recruitment_applications
        SET archived_at = NULL,
            archived_by = NULL,
            updated_at = now()
      WHERE id = $1::uuid
        AND archived_at IS NOT NULL
      RETURNING id::text`,
    [applicationId],
  );
  if (!updated.rows[0]) {
    return { applicationId, archived: false, replayed: true };
  }
  await client.query(
    `INSERT INTO recruitment_application_events (
       tenant_id, application_id, event_type, payload, actor_user_account_id
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, 'unarchived', '{}'::jsonb, bomi.current_user_account_id()
     )`,
    [applicationId],
  );
  return { applicationId, archived: false };
}

async function loadApplication(client: SessionQueryClient, applicationId: string) {
  const result = await client.query<{
    id: string;
    business_id: string;
    scope_type: string;
    scope_id: string;
    stage: string;
    full_name: string;
    email: string;
    opening_id: string;
    hired_workforce_member_id: string | null;
  }>(
    `SELECT id::text, business_id::text, scope_type, scope_id::text, stage, full_name, email,
            opening_id::text, hired_workforce_member_id::text
       FROM recruitment_applications
      WHERE id = $1::uuid`,
    [applicationId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiException(404, "not_found", "Application was not found.");
  }
  await assertRecruitmentBusinessWithinOperatingContext(client, row.business_id);
  await requireRecruitment(client, "recruitment.read", row.scope_type, row.scope_id);
  return row;
}

async function listApplicationParticipants(client: SessionQueryClient, applicationId: string) {
  const result = await client.query<{
    user_account_id: string;
    participant_role: string;
    display_name: string | null;
    created_at: string;
  }>(
    `SELECT participant.user_account_id::text,
            participant.participant_role,
            participant.created_at::text,
            COALESCE(
              (
                SELECT member.legal_name
                  FROM workforce_members AS member
                 WHERE member.tenant_id = participant.tenant_id
                   AND member.user_account_id = participant.user_account_id
                   AND member.status = 'active'
                 ORDER BY member.updated_at DESC
                 LIMIT 1
              ),
              'Unknown user'
            ) AS display_name
       FROM recruitment_application_participants AS participant
      WHERE participant.tenant_id = bomi.current_tenant_id()
        AND participant.application_id = $1::uuid
      ORDER BY participant.participant_role, display_name, participant.user_account_id`,
    [applicationId],
  );
  return result.rows.map((row) => ({
    user_account_id: row.user_account_id,
    participant_role: row.participant_role,
    display_name: row.display_name ?? "Unknown user",
    created_at: row.created_at,
  }));
}

async function userMayRecruitAs(
  client: SessionQueryClient,
  scopeType: string,
  scopeId: string,
  userAccountId: string,
  mode: "reviewer" | "observer",
): Promise<boolean> {
  const codes =
    mode === "reviewer"
      ? ["recruitment.manage", "recruitment.hire"]
      : ["recruitment.read", "recruitment.manage", "recruitment.hire"];
  const result = await client.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM recruitment_permission_grants AS grants
         JOIN permissions AS permission ON permission.id = grants.permission_id
        WHERE grants.tenant_id = bomi.current_tenant_id()
          AND grants.actor_user_account_id = $1::uuid
          AND grants.status = 'active'
          AND grants.scope_type = $2
          AND grants.scope_id = $3::uuid
          AND permission.code = ANY($4::text[])
     ) AS ok`,
    [userAccountId, scopeType, scopeId, codes],
  );
  return result.rows[0]?.ok === true;
}

export async function getApplication(client: SessionQueryClient, applicationId: string) {
  const application = await loadApplication(client, applicationId);
  const [detail, notes, documents, events, participants] = await Promise.all([
    client.query(
      `SELECT application.*, opening.title AS opening_title, opening.slug AS opening_slug
         FROM recruitment_applications AS application
         JOIN recruitment_openings AS opening
           ON opening.tenant_id = application.tenant_id AND opening.id = application.opening_id
        WHERE application.id = $1::uuid`,
      [applicationId],
    ),
    client.query(
      `SELECT id, note, interview_outcome, offer_decision, created_by, created_at
         FROM recruitment_application_notes
        WHERE application_id = $1::uuid
        ORDER BY created_at, id`,
      [applicationId],
    ),
    client.query(
      `SELECT id, kind, file_name, content_type, byte_size, created_at
         FROM recruitment_application_documents
        WHERE application_id = $1::uuid
        ORDER BY created_at, id`,
      [applicationId],
    ),
    client.query(
      `SELECT event.id, event.event_type, event.from_stage, event.to_stage, event.payload,
              event.actor_user_account_id, event.occurred_at,
              actor.legal_name AS actor_display_name
         FROM recruitment_application_events AS event
         LEFT JOIN workforce_members AS actor
           ON actor.tenant_id = event.tenant_id
          AND actor.user_account_id = event.actor_user_account_id
        WHERE event.application_id = $1::uuid
        ORDER BY event.occurred_at, event.id`,
      [applicationId],
    ),
    listApplicationParticipants(client, applicationId),
  ]);
  return {
    application: detail.rows[0] ?? application,
    notes: notes.rows,
    documents: documents.rows,
    events: events.rows,
    participants,
  };
}

export async function changeApplicationStage(
  client: SessionQueryClient,
  applicationId: string,
  input: RecruitmentApplicationStageInput,
) {
  const application = await loadApplication(client, applicationId);
  await requireRecruitment(client, "recruitment.manage", application.scope_type, application.scope_id);
  const from = asStage(application.stage);
  if (!canTransitionStage(from, input.stage)) {
    throw new ApiException(400, "invalid_stage_transition", "That recruitment stage change is not allowed.");
  }
  if (stageRequiresReason(input.stage) && !input.reason) {
    throw new ApiException(400, "reason_required", "Record a reason before rejecting or withdrawing.");
  }
  const updated = await client.query(
    `UPDATE recruitment_applications
        SET stage = $2, decision_reason = COALESCE($3, decision_reason), updated_at = now()
      WHERE id = $1::uuid
      RETURNING *`,
    [applicationId, input.stage, input.reason ?? null],
  );
  await client.query(
    `INSERT INTO recruitment_application_events (
       tenant_id, application_id, event_type, from_stage, to_stage, payload, actor_user_account_id
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, 'stage_changed', $2, $3, $4::jsonb, bomi.current_user_account_id()
     )`,
    [applicationId, from, input.stage, JSON.stringify({ reason: input.reason ?? null })],
  );
  if (input.stage === "withdrawn" || input.stage === "rejected") {
    await purgeApplicationDocuments(client, applicationId, input.stage);
  }
  return updated.rows[0];
}

async function purgeApplicationDocuments(
  client: SessionQueryClient,
  applicationId: string,
  reason: "withdrawn" | "rejected" | "retention_expired",
) {
  const documents = await client.query<{ object_key: string; tenant_id: string }>(
    `SELECT object_key, tenant_id::text
       FROM recruitment_application_documents
      WHERE application_id = $1::uuid`,
    [applicationId],
  );
  for (const document of documents.rows) {
    await deletePrivateRecruitmentObject({
      tenantId: document.tenant_id,
      objectKey: document.object_key,
    });
  }
  if (documents.rows.length > 0) {
    await client.query(`DELETE FROM recruitment_application_documents WHERE application_id = $1::uuid`, [
      applicationId,
    ]);
    await client.query(
      `INSERT INTO recruitment_application_events (
         tenant_id, application_id, event_type, payload, actor_user_account_id
       ) VALUES (
         bomi.current_tenant_id(), $1::uuid, 'documents_purged', $2::jsonb, bomi.current_user_account_id()
       )`,
      [applicationId, JSON.stringify({ reason, count: documents.rows.length })],
    );
  }
}

export async function expireApplicationRetention(
  client: SessionQueryClient,
  applicationId: string,
) {
  const application = await loadApplication(client, applicationId);
  await requireRecruitment(client, "recruitment.manage", application.scope_type, application.scope_id);
  if (application.stage !== "rejected" && application.stage !== "withdrawn") {
    throw new ApiException(
      400,
      "retention_not_eligible",
      "Retention deletion is available only after an application is rejected or withdrawn.",
    );
  }
  await purgeApplicationDocuments(client, applicationId, "retention_expired");
  return { applicationId, documentsPurged: true };
}

export async function assignApplication(
  client: SessionQueryClient,
  applicationId: string,
  input: RecruitmentApplicationAssignInput,
) {
  const application = await loadApplication(client, applicationId);
  await requireRecruitment(client, "recruitment.manage", application.scope_type, application.scope_id);
  const reviewers = [...new Set(input.reviewers)];
  const observers = [...new Set(input.observers.filter((id) => !reviewers.includes(id)))];
  for (const userAccountId of reviewers) {
    if (
      !(await userMayRecruitAs(
        client,
        application.scope_type,
        application.scope_id,
        userAccountId,
        "reviewer",
      ))
    ) {
      throw new ApiException(
        400,
        "invalid_reviewer",
        "Each responsible reviewer must hold recruitment.manage or recruitment.hire at this business.",
      );
    }
  }
  for (const userAccountId of observers) {
    if (
      !(await userMayRecruitAs(
        client,
        application.scope_type,
        application.scope_id,
        userAccountId,
        "observer",
      ))
    ) {
      throw new ApiException(
        400,
        "invalid_observer",
        "Each follower must hold recruitment.read or higher at this business.",
      );
    }
  }
  await client.query(
    `DELETE FROM recruitment_application_participants
      WHERE tenant_id = bomi.current_tenant_id()
        AND application_id = $1::uuid`,
    [applicationId],
  );
  const actorId = await client.query<{ id: string }>(
    `SELECT bomi.current_user_account_id()::text AS id`,
  );
  const assignedBy = actorId.rows[0]?.id ?? null;
  for (const userAccountId of reviewers) {
    await client.query(
      `INSERT INTO recruitment_application_participants (
         tenant_id, application_id, user_account_id, participant_role, assigned_by
       ) VALUES (
         bomi.current_tenant_id(), $1::uuid, $2::uuid, 'reviewer', $3::uuid
       )`,
      [applicationId, userAccountId, assignedBy],
    );
  }
  for (const userAccountId of observers) {
    await client.query(
      `INSERT INTO recruitment_application_participants (
         tenant_id, application_id, user_account_id, participant_role, assigned_by
       ) VALUES (
         bomi.current_tenant_id(), $1::uuid, $2::uuid, 'observer', $3::uuid
       )`,
      [applicationId, userAccountId, assignedBy],
    );
  }
  const primaryReviewer = reviewers[0] ?? null;
  const updated = await client.query(
    `UPDATE recruitment_applications
        SET reviewer_user_account_id = $2::uuid, updated_at = now()
      WHERE id = $1::uuid
      RETURNING *`,
    [applicationId, primaryReviewer],
  );
  await client.query(
    `INSERT INTO recruitment_application_events (
       tenant_id, application_id, event_type, payload, actor_user_account_id
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, 'participants_updated', $2::jsonb, bomi.current_user_account_id()
     )`,
    [
      applicationId,
      JSON.stringify({
        reviewers,
        observers,
        primaryReviewerUserAccountId: primaryReviewer,
      }),
    ],
  );
  return {
    application: updated.rows[0],
    participants: await listApplicationParticipants(client, applicationId),
  };
}

export async function addApplicationNote(
  client: SessionQueryClient,
  applicationId: string,
  input: RecruitmentApplicationNoteInput,
) {
  const application = await loadApplication(client, applicationId);
  await requireRecruitment(client, "recruitment.manage", application.scope_type, application.scope_id);
  const inserted = await client.query(
    `INSERT INTO recruitment_application_notes (
       tenant_id, application_id, note, interview_outcome, offer_decision, created_by
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, $2, $3, $4, bomi.current_user_account_id()
     )
     RETURNING *`,
    [applicationId, input.note, input.interviewOutcome ?? null, input.offerDecision ?? null],
  );
  await client.query(
    `INSERT INTO recruitment_application_events (
       tenant_id, application_id, event_type, payload, actor_user_account_id
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, 'note_added', '{}'::jsonb, bomi.current_user_account_id()
     )`,
    [applicationId],
  );
  return inserted.rows[0];
}

export async function prepareHireOnboarding(client: SessionQueryClient, applicationId: string) {
  const application = await loadApplication(client, applicationId);
  await requireRecruitment(client, "recruitment.hire", application.scope_type, application.scope_id);
  if (application.stage !== "hired") {
    throw new ApiException(400, "not_hired", "Mark the application hired before preparing onboarding.");
  }
  if (application.hired_workforce_member_id) {
    throw new ApiException(409, "already_onboarded", "This hired application already has a workforce record.");
  }
  const opening = await client.query<{ title: string; workforce_position_id: string | null }>(
    `SELECT title, workforce_position_id::text FROM recruitment_openings WHERE id = $1::uuid`,
    [application.opening_id],
  );
  return {
    applicationId,
    createsWorkforceRecords: false,
    suggested: {
      legalName: application.full_name,
      email: application.email,
      scopeType: application.scope_type,
      scopeId: application.scope_id,
      positionId: opening.rows[0]?.workforce_position_id ?? null,
      positionTitle: opening.rows[0]?.title ?? null,
    },
  };
}

export async function confirmHireOnboarding(
  client: SessionQueryClient,
  applicationId: string,
  input: RecruitmentHireConfirmInput,
) {
  const application = await loadApplication(client, applicationId);
  await requireRecruitment(client, "recruitment.hire", application.scope_type, application.scope_id);
  if (application.stage !== "hired") {
    throw new ApiException(400, "not_hired", "Mark the application hired before confirming onboarding.");
  }
  if (application.hired_workforce_member_id) {
    throw new ApiException(409, "already_onboarded", "This hired application already has a workforce record.");
  }
  const onboarded = await onboardStaffMember(client, {
    email: input.email,
    legalName: input.legalName,
    scopeType: input.scopeType,
    scopeId: input.scopeId,
    roleTemplateId: input.roleTemplateId,
    positionId: input.positionId,
    positionTitle: input.positionTitle,
    departmentId: input.departmentId,
    teamId: input.teamId,
  });
  await client.query(
    `UPDATE recruitment_applications
        SET hired_workforce_member_id = $2::uuid,
            hired_employment_id = $3::uuid,
            onboarding_confirmed_at = now(),
            updated_at = now()
      WHERE id = $1::uuid`,
    [applicationId, onboarded.workforceMemberId, onboarded.employmentId],
  );
  await client.query(
    `INSERT INTO recruitment_application_events (
       tenant_id, application_id, event_type, payload, actor_user_account_id
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, 'onboarding_confirmed', $2::jsonb, bomi.current_user_account_id()
     )`,
    [
      applicationId,
      JSON.stringify({
        workforceMemberId: onboarded.workforceMemberId,
        employmentId: onboarded.employmentId,
      }),
    ],
  );
  return { applicationId, onboarding: onboarded };
}

function decodeCvBytes(contentBase64: string): Buffer {
  try {
    return Buffer.from(contentBase64, "base64");
  } catch {
    throw new ApiException(400, "validation_failed", "CV content could not be read.");
  }
}

export async function storePublicCv(
  client: SessionQueryClient,
  publicReference: string,
  input: RecruitmentCvUploadInput,
) {
  const storefront = await storefrontBusiness(client);
  const application = await client.query<{ id: string; tenant_id: string; is_test: boolean }>(
    `SELECT id::text, tenant_id::text, is_test
       FROM recruitment_applications
      WHERE tenant_id = bomi.current_tenant_id()
        AND storefront_id = $1::uuid
        AND public_reference = $2
      LIMIT 1`,
    [storefront.storefrontId, publicReference],
  );
  const row = application.rows[0];
  if (!row) {
    throw new ApiException(404, "application_not_found", "The application could not be found.");
  }
  await requireApplicationIntake(client, storefront.businessId, row.is_test === true);
  const existing = await client.query<{ id: string }>(
    `SELECT id::text FROM recruitment_application_documents
      WHERE application_id = $1::uuid AND kind = 'cv'
      LIMIT 1`,
    [row.id],
  );
  if (existing.rows[0]) {
    return { stored: true, replayed: true };
  }
  const bytes = decodeCvBytes(input.contentBase64);
  try {
    assertCvContent({ contentType: input.contentType, byteSize: bytes.length, bytes });
  } catch (error) {
    throw new ApiException(
      400,
      "cv_invalid",
      error instanceof Error ? error.message : "CV file is not allowed.",
    );
  }
  const documentId = (
    await client.query<{ id: string }>("SELECT gen_random_uuid()::text AS id")
  ).rows[0]?.id;
  if (!documentId) {
    throw new ApiException(503, "cv_store_failed", "The CV could not be stored privately.");
  }
  const objectKey = privateRecruitmentObjectKey(row.tenant_id, row.id, documentId);
  const stored = await putPrivateRecruitmentObject({
    tenantId: row.tenant_id,
    objectKey,
    contentType: input.contentType,
    bytes,
  });
  await client.query(
    `INSERT INTO recruitment_application_documents (
       id, tenant_id, application_id, kind, file_name, content_type, byte_size,
       checksum_sha256, storage_provider, bucket, object_key
     ) VALUES (
       $1::uuid, bomi.current_tenant_id(), $2::uuid, 'cv', $3, $4, $5,
       $6, $7, $8, $9
     )`,
    [
      documentId,
      row.id,
      sanitizeCvFileName(input.fileName),
      input.contentType,
      bytes.length,
      createHash("sha256").update(bytes).digest("hex"),
      stored.bucket === "local-private-disposable" ? "local-private-disposable" : "r2-private",
      stored.bucket,
      stored.objectKey,
    ],
  );
  await client.query(
    `INSERT INTO recruitment_application_events (
       tenant_id, application_id, event_type, payload
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, 'cv_stored', $2::jsonb
     )`,
    [row.id, JSON.stringify({ documentId, byteSize: bytes.length })],
  );
  return { stored: true, replayed: false };
}

export async function createApplicationDocumentDownload(
  client: SessionQueryClient,
  applicationId: string,
  documentId: string,
  expiresInSeconds?: number,
) {
  const application = await loadApplication(client, applicationId);
  await requireRecruitment(client, "recruitment.read", application.scope_type, application.scope_id);
  const document = await client.query<{
    object_key: string;
    file_name: string;
    tenant_id: string;
  }>(
    `SELECT object_key, file_name, tenant_id::text
       FROM recruitment_application_documents
      WHERE id = $1::uuid AND application_id = $2::uuid`,
    [documentId, applicationId],
  );
  const row = document.rows[0];
  if (!row) {
    throw new ApiException(404, "not_found", "Document was not found.");
  }
  if (!row.object_key.startsWith(`${row.tenant_id}/recruitment/`)) {
    throw new ApiException(400, "validation_failed", "Object key is not a recruitment document.");
  }
  const download = await createPrivateRecruitmentDownload({
    tenantId: row.tenant_id,
    objectKey: row.object_key,
    expiresInSeconds,
  });
  return {
    fileName: row.file_name,
    expiresInSeconds: download.expiresInSeconds,
    url: download.url,
    public: false,
  };
}

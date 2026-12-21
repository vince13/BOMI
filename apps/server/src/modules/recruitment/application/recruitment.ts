import { createHash, randomBytes } from "node:crypto";
import type {
  RecruitmentApplicationAssignInput,
  RecruitmentApplicationNoteInput,
  RecruitmentApplicationStageInput,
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

function publicIngressEnabled(): boolean {
  return process.env.BOMI_RECRUITMENT_PUBLIC_INGRESS === "1";
}

function requirePublicIngress(): void {
  if (!publicIngressEnabled()) {
    throw new ApiException(
      503,
      "recruitment_ingress_disabled",
      "Recruitment application intake is not enabled.",
    );
  }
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
  });
}

const PUBLISHED_OPENING_COLUMNS = `slug, title, department_label, employment_type, work_pattern, location_label,
            summary, description, about_role, responsibilities, requirements, nice_to_have, reports_to, openings_count`;

export async function listPublishedOpenings(client: SessionQueryClient) {
  const storefront = await storefrontBusiness(client);
  const result = await client.query<PublishedOpeningRow>(
    `SELECT ${PUBLISHED_OPENING_COLUMNS}
       FROM recruitment_openings
      WHERE tenant_id = bomi.current_tenant_id()
        AND business_id = $1::uuid
        AND status = 'published'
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
        AND status = 'published'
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
  requirePublicIngress();
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    throw new ApiException(400, "idempotency_key_required", "A valid idempotency key is required.");
  }
  const storefront = await storefrontBusiness(client);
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
        AND status = 'published'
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
       fingerprint, idempotency_key, request_fingerprint, scope_type, scope_id
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, 'new',
       $5, $6, $7, $8, $9, $10, $11,
       $12, $13, $14, true, $15,
       $16, $17, $18, 'business', $1::uuid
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
      input.privacyNoticeVersion,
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
    [application.id, JSON.stringify({ reference: application.public_reference })],
  );
  return { reference: application.public_reference, duplicate: false, replayed: false };
}

export async function listOpenings(client: SessionQueryClient, businessId?: string) {
  if (businessId) {
    await requireRecruitment(client, "recruitment.read", "business", businessId);
  }
  const result = await client.query(
    `SELECT * FROM recruitment_openings
      WHERE tenant_id = bomi.current_tenant_id()
        AND ($1::uuid IS NULL OR business_id = $1::uuid)
      ORDER BY created_at DESC, id`,
    [businessId ?? null],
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
       workforce_position_id, scope_type, scope_id, created_by
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, $6,
       $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb,
       $14::jsonb, $15, $16, 'draft',
       $17::uuid, 'business', $1::uuid, bomi.current_user_account_id()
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
    ],
  );
  return inserted.rows[0];
}

export async function updateOpening(
  client: SessionQueryClient,
  openingId: string,
  input: RecruitmentOpeningUpdateInput,
) {
  const current = await client.query<{ business_id: string; scope_type: string; scope_id: string }>(
    `SELECT business_id::text, scope_type, scope_id::text FROM recruitment_openings WHERE id = $1::uuid`,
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
  const updated = await client.query(
    `UPDATE recruitment_openings
        SET title = COALESCE($2, title),
            department_label = COALESCE($3, department_label),
            employment_type = COALESCE($4, employment_type),
            work_pattern = COALESCE($5, work_pattern),
            location_label = COALESCE($6, location_label),
            summary = COALESCE($7, summary),
            description = COALESCE($8, description),
            about_role = COALESCE($9, about_role),
            responsibilities = COALESCE($10::jsonb, responsibilities),
            requirements = COALESCE($11::jsonb, requirements),
            nice_to_have = COALESCE($12::jsonb, nice_to_have),
            reports_to = COALESCE($13, reports_to),
            openings_count = COALESCE($14, openings_count),
            status = COALESCE($15, status),
            workforce_position_id = COALESCE($16::uuid, workforce_position_id),
            updated_at = now()
      WHERE id = $1::uuid
      RETURNING *`,
    [
      openingId,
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
    ],
  );
  return updated.rows[0];
}

export async function recruitmentOverview(client: SessionQueryClient, businessId?: string) {
  if (businessId) {
    await requireRecruitment(client, "recruitment.read", "business", businessId);
  }
  const result = await client.query<{ stage: string }>(
    `SELECT stage FROM recruitment_applications
      WHERE tenant_id = bomi.current_tenant_id()
        AND ($1::uuid IS NULL OR business_id = $1::uuid)`,
    [businessId ?? null],
  );
  return overviewCounts(result.rows.map((row) => row.stage));
}

export async function listApplications(client: SessionQueryClient, businessId?: string) {
  if (businessId) {
    await requireRecruitment(client, "recruitment.read", "business", businessId);
  }
  const result = await client.query(
    `SELECT application.*, opening.title AS opening_title, opening.slug AS opening_slug
       FROM recruitment_applications AS application
       JOIN recruitment_openings AS opening
         ON opening.tenant_id = application.tenant_id
        AND opening.id = application.opening_id
      WHERE application.tenant_id = bomi.current_tenant_id()
        AND ($1::uuid IS NULL OR application.business_id = $1::uuid)
      ORDER BY application.submitted_at DESC, application.id`,
    [businessId ?? null],
  );
  return result.rows;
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
  await requireRecruitment(client, "recruitment.read", row.scope_type, row.scope_id);
  return row;
}

export async function getApplication(client: SessionQueryClient, applicationId: string) {
  const application = await loadApplication(client, applicationId);
  const [detail, notes, documents, events] = await Promise.all([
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
      `SELECT id, event_type, from_stage, to_stage, payload, actor_user_account_id, occurred_at
         FROM recruitment_application_events
        WHERE application_id = $1::uuid
        ORDER BY occurred_at, id`,
      [applicationId],
    ),
  ]);
  return {
    application: detail.rows[0] ?? application,
    notes: notes.rows,
    documents: documents.rows,
    events: events.rows,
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
  const updated = await client.query(
    `UPDATE recruitment_applications
        SET reviewer_user_account_id = $2::uuid, updated_at = now()
      WHERE id = $1::uuid
      RETURNING *`,
    [applicationId, input.reviewerUserAccountId],
  );
  await client.query(
    `INSERT INTO recruitment_application_events (
       tenant_id, application_id, event_type, payload, actor_user_account_id
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, 'reviewer_assigned', $2::jsonb, bomi.current_user_account_id()
     )`,
    [applicationId, JSON.stringify({ reviewerUserAccountId: input.reviewerUserAccountId })],
  );
  return updated.rows[0];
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
  requirePublicIngress();
  const storefront = await storefrontBusiness(client);
  const application = await client.query<{ id: string; tenant_id: string }>(
    `SELECT id::text, tenant_id::text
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

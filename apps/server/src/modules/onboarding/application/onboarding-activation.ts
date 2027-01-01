import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import {
  permissionGranted,
  requirePermission,
} from "../../organisation/application/require-permission";
import type { OnboardingActivateInput } from "@bomi/validation";
import { applyRoleTemplateGrants } from "../../organisation/application/apply-role-template";
import { completeModelAActivationAfterOnboarding } from "../../organisation/application/business-activation";
import { rethrowOnboarding } from "./onboarding";

export interface ActivationOutcome {
  sessionId: string;
  status: string;
  legalEntityId: string;
  businessId: string;
  brandId: string;
  branchId: string;
  locationId: string;
  bootstrapActorUserAccountId: string;
  idempotent: boolean;
}

type DraftBusiness = {
  legalName?: string;
  operatingName?: string;
  profile?: string;
  existingLegalEntityId?: string;
  registrationNumber?: string;
  jurisdiction?: string;
};
type DraftOwnerContact = {
  name?: string;
  email?: string;
  phone?: string;
};
type DraftLocation = { name?: string };
type DraftActivation = {
  bootstrapAdminUserAccountId?: string;
  industryModules?: string[];
};

const ALLOWED_INDUSTRY_MODULES = new Set([
  "food_and_beverage",
  "hospitality",
  "construction",
]);

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readDraftStrings(draft: Record<string, unknown>) {
  const business = (draft.business ?? {}) as DraftBusiness;
  const ownerContact = (draft.ownerContact ?? {}) as DraftOwnerContact;
  const proposedLocation = (draft.proposedLocation ?? {}) as DraftLocation;
  const activation = (draft.activation ?? {}) as DraftActivation;
  const legalName = String(business.legalName ?? "").trim();
  const operatingName = String(business.operatingName ?? "").trim() || legalName;
  const profileSummary = String(business.profile ?? "").trim() || null;
  const existingLegalEntityRaw = String(business.existingLegalEntityId ?? "").trim();
  const existingLegalEntityId = existingLegalEntityRaw || null;
  const registrationNumber = String(business.registrationNumber ?? "").trim() || null;
  const jurisdiction = String(business.jurisdiction ?? "").trim() || null;
  const contactEmailRaw = String(ownerContact.email ?? "").trim();
  const contactEmail =
    contactEmailRaw && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmailRaw)
      ? contactEmailRaw
      : null;
  const contactPhone = String(ownerContact.phone ?? "").trim().slice(0, 50) || null;
  const locationName = String(proposedLocation.name ?? "").trim();
  return {
    legalName,
    operatingName,
    profileSummary,
    existingLegalEntityId,
    registrationNumber,
    jurisdiction,
    contactEmail,
    contactPhone,
    locationName,
    activation,
  };
}

function resolveIndustryModules(draft: Record<string, unknown>): string[] {
  const activation = (draft.activation ?? {}) as DraftActivation;
  const raw = Array.isArray(activation.industryModules) ? activation.industryModules : [];
  const codes = raw
    .map((value) => String(value).trim())
    .filter((code) => ALLOWED_INDUSTRY_MODULES.has(code));
  if (codes.length > 0) {
    return [...new Set(codes)];
  }
  throw new ApiException(
    400,
    "industry_modules_required",
    "Select at least one business activity (industry module) before activation.",
  );
}

function businessAdminTemplatesForModules(moduleCodes: readonly string[]): string[] {
  const templates: string[] = [];
  if (moduleCodes.includes("food_and_beverage")) {
    templates.push("business_fb_operations_admin");
  }
  if (moduleCodes.includes("construction")) {
    templates.push("business_construction_operations_admin");
  }
  if (moduleCodes.includes("hospitality")) {
    templates.push("business_hospitality_read");
  }
  return templates;
}

async function insertModuleActivation(
  client: SessionQueryClient,
  moduleCode: string,
  businessId: string,
  ownerId: string,
) {
  await client.query(
    `INSERT INTO industry_module_activations (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
     SELECT bomi.current_tenant_id(), $1, 'business', $2::uuid, 'active', $3::uuid
      WHERE NOT EXISTS (
        SELECT 1 FROM industry_module_activations AS a
         WHERE a.tenant_id = bomi.current_tenant_id()
           AND a.module_code = $1
           AND a.scope_type = 'business'
           AND a.scope_id = $2::uuid
           AND a.status = 'active'
      )`,
    [moduleCode, businessId, ownerId],
  );
}

async function recordReference(
  client: SessionQueryClient,
  sessionId: string,
  referenceType: string,
  referenceId: string,
) {
  await client.query(
    `INSERT INTO onboarding_references (tenant_id, session_id, reference_type, reference_id, reference_state)
     SELECT bomi.current_tenant_id(), $1::uuid, $2, $3::uuid, 'resolved'
      WHERE NOT EXISTS (
        SELECT 1 FROM onboarding_references AS r
         WHERE r.tenant_id = bomi.current_tenant_id()
           AND r.session_id = $1::uuid
           AND r.reference_type = $2
           AND r.reference_id = $3::uuid
      )`,
    [sessionId, referenceType, referenceId],
  );
}

async function assertMayActivateOnboarding(
  client: SessionQueryClient,
  sessionId: string,
): Promise<void> {
  const mayManageGrants = await permissionGranted(client, {
    permissionCode: "access.manage_grants",
    scopeType: "tenant",
    scopeId: null,
  });
  if (mayManageGrants) {
    return;
  }
  const modelAOwnerActivate = await client.query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM business_activation_requests AS r
        WHERE r.onboarding_session_id = $1::uuid
          AND r.host_tenant_id = bomi.current_tenant_id()
          AND r.arrangement = 'model_a'
          AND r.initiator_user_account_id = bomi.current_user_account_id()
          AND r.owner_confirmed_at IS NOT NULL
     ) AS ok`,
    [sessionId],
  );
  if (modelAOwnerActivate.rows[0]?.ok === true) {
    await requirePermission(client, {
      permissionCode: "shared.initiate_business_activation",
      scopeType: "tenant",
      scopeId: null,
    });
    return;
  }
  throw new ApiException(403, "permission_denied", "Permission is not granted.");
}

export async function activateOnboardingSession(
  client: SessionQueryClient,
  sessionId: string,
  input: OnboardingActivateInput,
): Promise<ActivationOutcome> {
  await assertMayActivateOnboarding(client, sessionId);

  const existing = await client.query<{
    legal_entity_id: string;
    business_id: string;
    brand_id: string;
    branch_id: string;
    location_id: string;
    bootstrap_actor_user_account_id: string;
  }>(
    `SELECT legal_entity_id, business_id, brand_id, branch_id, location_id, bootstrap_actor_user_account_id
       FROM onboarding_activation_outcomes
      WHERE session_id = $1::uuid`,
    [sessionId],
  );
  if (existing.rows[0]) {
    const row = existing.rows[0];
    await completeModelAActivationAfterOnboarding(client, sessionId);
    return {
      sessionId,
      status: "activated",
      legalEntityId: row.legal_entity_id,
      businessId: row.business_id,
      brandId: row.brand_id,
      branchId: row.branch_id,
      locationId: row.location_id,
      bootstrapActorUserAccountId: row.bootstrap_actor_user_account_id,
      idempotent: true,
    };
  }

  const sessionRes = await client.query<{
    status: string;
    revision: string;
    draft_content: Record<string, unknown>;
    owner_user_account_id: string;
  }>(
    `SELECT status, revision::text, draft_content, owner_user_account_id
       FROM onboarding_sessions
      WHERE id = $1::uuid
      FOR UPDATE`,
    [sessionId],
  );
  const session = sessionRes.rows[0];
  if (!session) throw new ApiException(403, "permission_denied", "Permission is not granted.");
  if (session.status === "activated") {
    throw new ApiException(400, "onboarding_validation", "Session already activated.");
  }
  if (session.status !== "approved") {
    throw new ApiException(
      400,
      "onboarding_validation",
      "Only approved sessions can be activated.",
    );
  }
  if (Number(session.revision) !== input.expectedRevision) {
    throw new ApiException(409, "onboarding_conflict", "Onboarding revision conflict; reload and retry.");
  }

  const approveCheck = await client.query(
    `SELECT 1 FROM onboarding_reviews AS r
       JOIN onboarding_revisions AS rev ON rev.id = r.revision_id AND rev.session_id = $1::uuid
      WHERE r.session_id = $1::uuid AND r.decision = 'approve' LIMIT 1`,
    [sessionId],
  );
  if (!approveCheck.rows.length) {
    throw new ApiException(400, "onboarding_validation", "An approve review is required before activation.");
  }

  const draft = session.draft_content ?? {};
  const moduleCodes = resolveIndustryModules(draft);
  const {
    legalName,
    operatingName,
    profileSummary,
    existingLegalEntityId,
    registrationNumber,
    jurisdiction,
    contactEmail,
    contactPhone,
    locationName,
    activation,
  } = readDraftStrings(draft);
  if (!legalName && !existingLegalEntityId) {
    throw new ApiException(400, "onboarding_validation", "draft.business.legalName is required to activate.");
  }
  if (existingLegalEntityId && !UUID_PATTERN.test(existingLegalEntityId)) {
    throw new ApiException(
      400,
      "onboarding_validation",
      "draft.business.existingLegalEntityId must be a valid legal entity identifier.",
    );
  }
  if (!locationName) {
    throw new ApiException(
      400,
      "onboarding_validation",
      "draft.proposedLocation.name is required to activate.",
    );
  }

  const actorRes = await client.query<{ actor: string }>(
    `SELECT bomi.current_user_account_id() AS actor`,
  );
  const activator = actorRes.rows[0]?.actor;
  if (!activator) throw new ApiException(403, "permission_denied", "Permission is not granted.");

  const bootstrapActor = activation.bootstrapAdminUserAccountId?.trim();
  if (!bootstrapActor) {
    throw new ApiException(
      400,
      "onboarding_validation",
      "draft.activation.bootstrapAdminUserAccountId is required (set the client administrator on the People step).",
    );
  }
  if (bootstrapActor === activator) {
    throw new ApiException(
      400,
      "onboarding_validation",
      "Bootstrap administrator must be a different user than the activator.",
    );
  }

  /** Canonical org row owner is the client's designated admin, not the BOMI staff member activating. */
  const recordOwner = bootstrapActor;

  try {
    let legalEntityId: string;
    let effectiveOperatingName = operatingName;
    if (existingLegalEntityId) {
      const existingLe = await client.query<{ id: string; name: string }>(
        `SELECT id, name
           FROM legal_entities
          WHERE id = $1::uuid
            AND tenant_id = bomi.current_tenant_id()
            AND status = 'active'`,
        [existingLegalEntityId],
      );
      if (!existingLe.rows[0]) {
        throw new ApiException(
          400,
          "onboarding_validation",
          "Selected existing legal entity was not found in this tenant.",
        );
      }
      legalEntityId = existingLe.rows[0].id;
      if (!effectiveOperatingName) {
        effectiveOperatingName = existingLe.rows[0].name;
      }
    } else {
      const le = await client.query<{ id: string }>(
        `INSERT INTO legal_entities (
           tenant_id, name, registration_number, jurisdiction, status, owner_user_account_id
         )
         VALUES (bomi.current_tenant_id(), $1, $2, $3, 'active', $4::uuid)
         RETURNING id`,
        [legalName, registrationNumber, jurisdiction, recordOwner],
      );
      legalEntityId = le.rows[0]!.id;
    }

    const biz = await client.query<{ id: string }>(
      `INSERT INTO businesses (
         tenant_id, legal_entity_id, name, profile_summary, contact_email, contact_phone,
         status, owner_user_account_id
       )
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4, $5, 'active', $6::uuid)
       RETURNING id`,
      [
        legalEntityId,
        effectiveOperatingName,
        profileSummary ? profileSummary.slice(0, 1000) : null,
        contactEmail,
        contactPhone,
        recordOwner,
      ],
    );
    const businessId = biz.rows[0]!.id;

    const brand = await client.query<{ id: string }>(
      `INSERT INTO brands (tenant_id, business_id, name, status, owner_user_account_id)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'active', $3::uuid)
       RETURNING id`,
      [businessId, `${effectiveOperatingName} (brand)`, recordOwner],
    );
    const brandId = brand.rows[0]!.id;

    const branch = await client.query<{ id: string }>(
      `INSERT INTO branches (tenant_id, business_id, brand_id, name, status, owner_user_account_id)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, 'Main', 'active', $3::uuid)
       RETURNING id`,
      [businessId, brandId, recordOwner],
    );
    const branchId = branch.rows[0]!.id;

    const loc = await client.query<{ id: string }>(
      `INSERT INTO locations (tenant_id, branch_id, name, status, owner_user_account_id)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'active', $3::uuid)
       RETURNING id`,
      [branchId, locationName, recordOwner],
    );
    const locationId = loc.rows[0]!.id;

    for (const moduleCode of moduleCodes) {
      await insertModuleActivation(client, moduleCode, businessId, recordOwner);
    }
    await client.query("SELECT set_config('bomi.onboarding_activation', '1', true)");
    await client.query("SELECT set_config('bomi.onboarding_activation_subject', $1, true)", [
      bootstrapActor,
    ]);
    await client.query("SAVEPOINT onboarding_bootstrap_grants");
    try {
      await applyRoleTemplateGrants(
        client,
        {
          templateId: "tenant_bootstrap_admin",
          actorUserAccountId: bootstrapActor,
          scopeType: "tenant",
          scopeId: null,
          anchorBusinessScopeId: businessId,
        },
        activator,
      );
      for (const templateId of businessAdminTemplatesForModules(moduleCodes)) {
        await applyRoleTemplateGrants(
          client,
          {
            templateId,
            actorUserAccountId: bootstrapActor,
            scopeType: "business",
            scopeId: businessId,
          },
          activator,
        );
      }
      await client.query("RELEASE SAVEPOINT onboarding_bootstrap_grants");
    } catch (grantError) {
      await client.query("ROLLBACK TO SAVEPOINT onboarding_bootstrap_grants");
      try {
        await client.query("SELECT set_config('bomi.onboarding_activation', '', true)");
        await client.query("SELECT set_config('bomi.onboarding_activation_subject', '', true)");
      } catch {
        // ignore
      }
      throw grantError;
    }
    try {
      await client.query("SELECT set_config('bomi.onboarding_activation', '', true)");
      await client.query("SELECT set_config('bomi.onboarding_activation_subject', '', true)");
    } catch {
      // ignore
    }

    for (const [type, refId] of [
      ["legal_entity", legalEntityId],
      ["business", businessId],
      ["brand", brandId],
      ["branch", branchId],
      ["location", locationId],
    ] as const) {
      await recordReference(client, sessionId, type, refId);
    }

    await client.query(
      `INSERT INTO onboarding_activation_outcomes (
         tenant_id, session_id, legal_entity_id, business_id, brand_id, branch_id, location_id,
         bootstrap_actor_user_account_id, activated_by
       )
       VALUES (
         bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid,
         $7::uuid, $8::uuid
       )`,
      [
        sessionId,
        legalEntityId,
        businessId,
        brandId,
        branchId,
        locationId,
        bootstrapActor,
        activator,
      ],
    );

    const updated = await client.query<{ status: string }>(
      `UPDATE onboarding_sessions
          SET status = 'activated',
              revision = revision + 1,
              scope_type = 'business',
              scope_id = $2::uuid,
              updated_at = now()
        WHERE id = $1::uuid AND status = 'approved'
        RETURNING status`,
      [sessionId, businessId],
    );
    if (!updated.rows[0]) {
      throw new ApiException(409, "onboarding_conflict", "Activation status transition failed.");
    }

    await completeModelAActivationAfterOnboarding(client, sessionId);

    return {
      sessionId,
      status: "activated",
      legalEntityId,
      businessId,
      brandId,
      branchId,
      locationId,
      bootstrapActorUserAccountId: bootstrapActor,
      idempotent: false,
    };
  } catch (error) {
    rethrowOnboarding(error);
  }
}
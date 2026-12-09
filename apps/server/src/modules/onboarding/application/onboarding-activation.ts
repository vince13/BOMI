import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import { requirePermission } from "../../organisation/application/require-permission";
import type { OnboardingActivateInput } from "@bomi/validation";
import {
  BUSINESS_BOOTSTRAP_FB_ADMIN_CODES,
  TENANT_BOOTSTRAP_ADMIN_ACCESS_CODES,
} from "./bootstrap-grant-templates";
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

type DraftBusiness = { legalName?: string; operatingName?: string };
type DraftLocation = { name?: string };
type DraftActivation = { bootstrapAdminUserAccountId?: string };

function readDraftStrings(draft: Record<string, unknown>) {
  const business = (draft.business ?? {}) as DraftBusiness;
  const proposedLocation = (draft.proposedLocation ?? {}) as DraftLocation;
  const activation = (draft.activation ?? {}) as DraftActivation;
  const legalName = String(business.legalName ?? "").trim();
  const operatingName = String(business.operatingName ?? "").trim() || legalName;
  const locationName = String(proposedLocation.name ?? "").trim();
  return { legalName, operatingName, locationName, activation };
}

async function insertGrants(
  client: SessionQueryClient,
  table: "access_permission_grants" | "fb_permission_grants",
  actorId: string,
  codes: readonly string[],
  scopeType: "tenant" | "business",
  scopeId: string | null,
  ownerId: string,
) {
  for (const code of codes) {
    await client.query(
      `INSERT INTO ${table} (
         tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
       )
       SELECT bomi.current_tenant_id(), $1::uuid, p.id, $2, $3::uuid, 'active', $4::uuid
         FROM permissions AS p
        WHERE p.code = $5
          AND NOT EXISTS (
            SELECT 1 FROM ${table} AS g
             WHERE g.tenant_id = bomi.current_tenant_id()
               AND g.actor_user_account_id = $1::uuid
               AND g.permission_id = p.id
               AND g.scope_type = $2
               AND g.scope_id IS NOT DISTINCT FROM $3::uuid
               AND g.status = 'active'
          )`,
      [actorId, scopeType, scopeId, ownerId, code],
    );
  }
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

export async function activateOnboardingSession(
  client: SessionQueryClient,
  sessionId: string,
  input: OnboardingActivateInput,
): Promise<ActivationOutcome> {
  await requirePermission(client, {
    permissionCode: "access.manage_grants",
    scopeType: "tenant",
    scopeId: null,
  });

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
  const { legalName, operatingName, locationName, activation } = readDraftStrings(draft);
  if (!legalName) {
    throw new ApiException(400, "onboarding_validation", "draft.business.legalName is required to activate.");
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

  const bootstrapActor =
    activation.bootstrapAdminUserAccountId?.trim() || session.owner_user_account_id;

  try {
    const le = await client.query<{ id: string }>(
      `INSERT INTO legal_entities (tenant_id, name, status, owner_user_account_id)
       VALUES (bomi.current_tenant_id(), $1, 'active', $2::uuid)
       RETURNING id`,
      [legalName, activator],
    );
    const legalEntityId = le.rows[0]!.id;

    const biz = await client.query<{ id: string }>(
      `INSERT INTO businesses (tenant_id, legal_entity_id, name, status, owner_user_account_id)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'active', $3::uuid)
       RETURNING id`,
      [legalEntityId, operatingName, activator],
    );
    const businessId = biz.rows[0]!.id;

    const brand = await client.query<{ id: string }>(
      `INSERT INTO brands (tenant_id, business_id, name, status, owner_user_account_id)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'active', $3::uuid)
       RETURNING id`,
      [businessId, `${operatingName} (brand)`, activator],
    );
    const brandId = brand.rows[0]!.id;

    const branch = await client.query<{ id: string }>(
      `INSERT INTO branches (tenant_id, business_id, brand_id, name, status, owner_user_account_id)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, 'Main', 'active', $3::uuid)
       RETURNING id`,
      [businessId, brandId, activator],
    );
    const branchId = branch.rows[0]!.id;

    const loc = await client.query<{ id: string }>(
      `INSERT INTO locations (tenant_id, branch_id, name, status, owner_user_account_id)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'active', $3::uuid)
       RETURNING id`,
      [branchId, locationName, activator],
    );
    const locationId = loc.rows[0]!.id;

    await insertModuleActivation(client, "food_and_beverage", businessId, activator);
    await insertGrants(
      client,
      "access_permission_grants",
      bootstrapActor,
      TENANT_BOOTSTRAP_ADMIN_ACCESS_CODES,
      "tenant",
      null,
      activator,
    );
    await insertGrants(
      client,
      "access_permission_grants",
      bootstrapActor,
      BUSINESS_BOOTSTRAP_FB_ADMIN_CODES,
      "business",
      businessId,
      activator,
    );
    await insertGrants(
      client,
      "fb_permission_grants",
      bootstrapActor,
      BUSINESS_BOOTSTRAP_FB_ADMIN_CODES.filter((c) => c.startsWith("food_and_beverage.")),
      "business",
      businessId,
      activator,
    );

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
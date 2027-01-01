import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { insertIdempotentGrant } from "./apply-role-template";
import { grantTableForPermissionCode } from "./permission-grant-table";
import { permissionGranted } from "./require-permission";

/**
 * Option A (BL01-PROD-001): Tenant-root `access.manage_grants` authorises business activation
 * initiation, confirmation, linking, and independent-tenant provisioning within the active
 * session tenant (explicit tenant-root `shared.initiate_business_activation` remains supported).
 * Business-scoped `access.manage_grants`, revoked/inactive grants, ordinary members, and
 * cross-tenant actors are strictly denied.
 */
async function requireBusinessActivationInitiatorAuthority(
  client: SessionQueryClient,
): Promise<void> {
  const hasTenantManageGrants = await permissionGranted(client, {
    permissionCode: "access.manage_grants",
    scopeType: "tenant",
    scopeId: null,
  });
  if (hasTenantManageGrants) {
    return;
  }
  const hasLegacyInitiate = await permissionGranted(client, {
    permissionCode: "shared.initiate_business_activation",
    scopeType: "tenant",
    scopeId: null,
  });
  if (hasLegacyInitiate) {
    return;
  }
  throw new ApiException(403, "permission_denied", "Permission is not granted.");
}

async function grantInitiatorModelAOperateAccess(
  client: SessionQueryClient,
  requestId: string,
  businessId: string,
): Promise<void> {
  const row = await client.query<{ initiator: string }>(
    `SELECT initiator_user_account_id AS initiator
       FROM business_activation_requests
      WHERE id = $1::uuid AND host_tenant_id = bomi.current_tenant_id()`,
    [requestId],
  );
  const initiator = row.rows[0]?.initiator;
  if (!initiator) return;
  /**
   * Starter read grants let the initiating owner open inventory and workforce lists for the
   * new business in the PWA. Forms visibility follows workflow.submit on the bootstrap admin;
   * these are not module-admin templates.
   */
  const starterCodes = ["inventory.read", "workforce.read"] as const;
  for (const code of starterCodes) {
    const table = grantTableForPermissionCode(code);
    await insertIdempotentGrant(
      client,
      table,
      initiator,
      code,
      "business",
      businessId,
      initiator,
    );
  }
}

export type ActivationArrangement = "model_a" | "model_b";

export interface BusinessActivationRequestRow extends Record<string, unknown> {
  id: string;
  initiator_user_account_id: string;
  arrangement: ActivationArrangement;
  host_tenant_id: string;
  provisioned_tenant_id: string | null;
  onboarding_session_id: string | null;
  status: string;
  owner_confirmed_at: string | null;
  owner_confirmed_by: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export async function listBusinessActivationRequests(
  client: SessionQueryClient,
): Promise<BusinessActivationRequestRow[]> {
  const result = await client.query<BusinessActivationRequestRow>(
    `SELECT id, initiator_user_account_id, arrangement, host_tenant_id,
            provisioned_tenant_id, onboarding_session_id, status,
            owner_confirmed_at, owner_confirmed_by, last_error,
            created_at, updated_at
       FROM business_activation_requests
      WHERE host_tenant_id = bomi.current_tenant_id()
      ORDER BY updated_at DESC, created_at DESC
      LIMIT 50`,
  );
  return result.rows;
}

export async function createBusinessActivationRequest(
  client: SessionQueryClient,
  input: { arrangement: ActivationArrangement; hostTenantId: string },
) {
  await requireBusinessActivationInitiatorAuthority(client);
  const actor = await client.query<{ id: string }>(
    `SELECT bomi.current_user_account_id() AS id`,
  );
  const initiator = actor.rows[0]?.id;
  if (!initiator) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  const result = await client.query<{ id: string; status: string }>(
    `INSERT INTO business_activation_requests (
       initiator_user_account_id, arrangement, host_tenant_id, status
     ) VALUES ($1::uuid, $2, bomi.current_tenant_id(), 'draft')
     RETURNING id, status`,
    [initiator, input.arrangement],
  );
  const row = result.rows[0];
  if (!row) throw new ApiException(503, "activation_failed", "Activation request could not be created.");
  return row;
}

export async function confirmBusinessActivationOwner(
  client: SessionQueryClient,
  requestId: string,
) {
  await requireBusinessActivationInitiatorAuthority(client);
  const actor = await client.query<{ id: string }>(
    `SELECT bomi.current_user_account_id() AS id`,
  );
  const confirmer = actor.rows[0]?.id;
  if (!confirmer) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  const prior = await client.query<{ status: string }>(
    `SELECT status FROM business_activation_requests
      WHERE id = $1::uuid AND host_tenant_id = bomi.current_tenant_id()
        AND initiator_user_account_id = $2::uuid`,
    [requestId, confirmer],
  );
  const updated = await client.query<{ id: string; status: string; arrangement: string }>(
    `UPDATE business_activation_requests
        SET owner_confirmed_at = now(),
            owner_confirmed_by = $2::uuid,
            status = CASE
              WHEN status = 'draft' THEN 'awaiting_review'
              ELSE status
            END,
            updated_at = now()
      WHERE id = $1::uuid
        AND host_tenant_id = bomi.current_tenant_id()
        AND initiator_user_account_id = $2::uuid
        AND status IN ('draft', 'awaiting_review')
      RETURNING id, status, arrangement`,
    [requestId, confirmer],
  );
  const row = updated.rows[0];
  if (!row) {
    throw new ApiException(409, "activation_conflict", "Owner confirmation is not allowed in this state.");
  }
  if (prior.rows[0]?.status === "draft") {
    await client.query(`SELECT bomi.record_business_activation_audit($1::uuid)`, [requestId]);
  }
  return row;
}

export async function provisionIndependentTenantActivation(
  client: SessionQueryClient,
  requestId: string,
  legalName: string,
) {
  await requireBusinessActivationInitiatorAuthority(client);
  const locked = await client.query<{
    id: string;
    status: string;
    arrangement: string;
    owner_confirmed_at: string | null;
    provisioned_tenant_id: string | null;
  }>(
    `SELECT id, status, arrangement, owner_confirmed_at, provisioned_tenant_id
       FROM business_activation_requests
      WHERE id = $1::uuid
        AND host_tenant_id = bomi.current_tenant_id()
        AND initiator_user_account_id = bomi.current_user_account_id()
      FOR UPDATE`,
    [requestId],
  );
  const row = locked.rows[0];
  if (!row || row.arrangement !== "model_b") {
    throw new ApiException(400, "activation_validation", "Invalid independent activation request.");
  }
  if (!row.owner_confirmed_at) {
    throw new ApiException(400, "activation_validation", "Owner confirmation is required before provisioning.");
  }
  if (row.status === "active" && row.provisioned_tenant_id) {
    return {
      requestId,
      status: "active",
      provisionedTenantId: row.provisioned_tenant_id,
      idempotent: true,
    };
  }
  if (row.status !== "awaiting_review" && row.status !== "failed") {
    throw new ApiException(409, "activation_conflict", "Provisioning is not allowed in this state.");
  }
  await client.query(
    `UPDATE business_activation_requests
        SET status = 'provisioning', last_error = NULL, updated_at = now()
      WHERE id = $1::uuid`,
    [requestId],
  );
  try {
    const provisioned = await client.query<{ tenant_id: string }>(
      `SELECT bomi.provision_independent_tenant_for_initiator($1) AS tenant_id`,
      [legalName.trim()],
    );
    const tenantId = provisioned.rows[0]?.tenant_id;
    if (!tenantId) throw new Error("provision returned no tenant");
    await client.query(
      `UPDATE business_activation_requests
          SET status = 'active',
              provisioned_tenant_id = $2::uuid,
              updated_at = now()
        WHERE id = $1::uuid`,
      [requestId, tenantId],
    );
    return { requestId, status: "active", provisionedTenantId: tenantId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "provisioning failed";
    await client.query(
      `UPDATE business_activation_requests
          SET status = 'failed', last_error = $2, updated_at = now()
        WHERE id = $1::uuid`,
      [requestId, message.slice(0, 500)],
    );
    throw new ApiException(503, "activation_provision_failed", "Independent tenant provisioning failed.");
  }
}

/** Finalise Model A activation when linked onboarding has activated into the host tenant. */
export async function completeModelAActivationAfterOnboarding(
  client: SessionQueryClient,
  sessionId: string,
): Promise<{ requestId: string; businessId: string } | null> {
  const outcome = await client.query<{ business_id: string }>(
    `SELECT o.business_id::text
       FROM onboarding_activation_outcomes AS o
       JOIN business_activation_requests AS r
         ON r.onboarding_session_id = o.session_id
        AND r.host_tenant_id = o.tenant_id
      WHERE o.session_id = $1::uuid
        AND o.tenant_id = bomi.current_tenant_id()
        AND r.arrangement = 'model_a'
        AND r.owner_confirmed_at IS NOT NULL
        AND r.status IN ('awaiting_review', 'active')
      LIMIT 1`,
    [sessionId],
  );
  const businessId = outcome.rows[0]?.business_id;
  if (!businessId) return null;
  const updated = await client.query<{ id: string }>(
    `UPDATE business_activation_requests
        SET status = 'active', updated_at = now()
      WHERE onboarding_session_id = $1::uuid
        AND host_tenant_id = bomi.current_tenant_id()
        AND arrangement = 'model_a'
        AND owner_confirmed_at IS NOT NULL
        AND status IN ('awaiting_review', 'active')
      RETURNING id`,
    [sessionId],
  );
  const requestId = updated.rows[0]?.id;
  if (!requestId) return null;
  await client.query("SELECT set_config('bomi.model_a_starter_grants', $1, true)", [businessId]);
  try {
    await grantInitiatorModelAOperateAccess(client, requestId, businessId);
  } finally {
    try {
      await client.query("SELECT set_config('bomi.model_a_starter_grants', '', true)");
    } catch {
      // transaction may be aborted
    }
  }
  return { requestId, businessId };
}

export async function linkActivationOnboardingSession(
  client: SessionQueryClient,
  requestId: string,
  sessionId: string,
) {
  await requireBusinessActivationInitiatorAuthority(client);
  const existing = await client.query<{
    id: string;
    onboarding_session_id: string | null;
    arrangement: string;
  }>(
    `SELECT id, onboarding_session_id, arrangement
       FROM business_activation_requests
      WHERE id = $1::uuid
        AND host_tenant_id = bomi.current_tenant_id()
        AND initiator_user_account_id = bomi.current_user_account_id()
      FOR UPDATE`,
    [requestId],
  );
  const row = existing.rows[0];
  if (!row || row.arrangement !== "model_a") {
    throw new ApiException(409, "activation_conflict", "Could not link onboarding session.");
  }
  if (row.onboarding_session_id === sessionId) {
    return { ok: true as const, idempotent: true };
  }
  if (row.onboarding_session_id && row.onboarding_session_id !== sessionId) {
    throw new ApiException(
      409,
      "activation_conflict",
      "Activation request is already linked to another onboarding session.",
    );
  }
  const updated = await client.query<{ id: string }>(
    `UPDATE business_activation_requests
        SET onboarding_session_id = $2::uuid, updated_at = now()
      WHERE id = $1::uuid
        AND host_tenant_id = bomi.current_tenant_id()
        AND initiator_user_account_id = bomi.current_user_account_id()
        AND arrangement = 'model_a'
      RETURNING id`,
    [requestId, sessionId],
  );
  if (!updated.rows[0]) {
    throw new ApiException(409, "activation_conflict", "Could not link onboarding session.");
  }
  return { ok: true as const, idempotent: false };
}
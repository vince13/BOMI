import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import {
  permissionGranted,
  requirePermission,
  requireWorkflowPermission,
  type PermissionScopeType,
} from "../../organisation/application/require-permission";
import type {
  OnboardingDraftUpdateInput,
  OnboardingReferenceCreateInput,
  OnboardingReviewCreateInput,
  OnboardingSessionCreateInput,
  OnboardingSourceCreateInput,
  OnboardingSubmitInput,
  OnboardingOwnerTransferInput,
} from "@bomi/validation";

// BOMI-IMPL-017 WP02 onboarding orchestration service.
// Orchestration only; NO competing source of truth. Reuses accepted canonical organisation/location, identity/membership,
// permission (@requirePermission, workflow.submit/approve; NO onboarding.*), @append-only @audit, existing services.
// Server-derived actor + tenant (@bomi.current_tenant_id, @bomi.current_user_account_id); NO client injection.
// @RLS + DB triggers (WP01) fail closed; service adds appropriate checks. NO silent canonical create/duplicate/overwrite;
// NO membership/permission/module provisioning; NO activation; submission != approval; approval != activation.
// NO-self-approval; append-only submitted revisions + review + source + reference; transaction + optimistic concurrency; .

export type OnboardingScopeType = PermissionScopeType;

export interface OnboardingSessionRow {
  id: string;
  tenant_id: string;
  scope_type: OnboardingScopeType;
  scope_id: string | null;
  organisation_id: string | null;
  owner_user_account_id: string;
  status: string;
  revision: string; // pg bigint -> string
  draft_content: unknown;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
}

const dbErrorCode = (e: unknown): string | undefined =>
  typeof e === "object" && e && "code" in e ? String((e as { code?: unknown }).code) : undefined;

/** Map DB integrity/RLS/serialization to safe ApiException. Never leak raw DB. */
export function rethrowOnboarding(error: unknown): never {
  const code = dbErrorCode(error);
  if (code === "42501")
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  if (code === "40001")
    throw new ApiException(
      409,
      "onboarding_conflict",
      "Onboarding revision conflict; reload and retry.",
    );
  if (code === "23505") throw new ApiException(409, "onboarding_conflict", "Onboarding conflict.");
  if (code === "23514" || code === "23503" || code === "22023" || code === "22P02")
    throw new ApiException(400, "onboarding_validation", "Onboarding validation failed.");
  throw error;
}

async function currentActor(client: SessionQueryClient): Promise<string> {
  const r = await client.query<{ actor: string | null; tenant: string | null }>(
    `SELECT bomi.current_user_account_id() AS actor, bomi.current_tenant_id() AS tenant`,
  );
  const actor = r.rows[0]?.actor;
  if (!actor) throw new ApiException(403, "permission_denied", "Permission is not granted.");
  return actor;
}

async function getSessionScope(
  client: SessionQueryClient,
  sessionId: string,
): Promise<{
  scopeType: OnboardingScopeType;
  scopeId: string | null;
  status: string;
  revision: number;
  owner: string;
}> {
  const r = await client.query<{
    scope_type: string;
    scope_id: string | null;
    status: string;
    revision: string;
    owner_user_account_id: string;
  }>(
    `SELECT scope_type, scope_id, status, revision::text, owner_user_account_id
       FROM onboarding_sessions WHERE id = $1::uuid`,
    [sessionId],
  );
  const row = r.rows[0];
  if (!row) throw new ApiException(403, "permission_denied", "Permission is not granted.");
  return {
    scopeType: row.scope_type as OnboardingScopeType,
    scopeId: row.scope_id,
    status: row.status,
    revision: Number(row.revision),
    owner: row.owner_user_account_id,
  };
}

export async function listOnboardingSessions(
  client: SessionQueryClient,
): Promise<OnboardingSessionRow[]> {
  const r = await client.query<OnboardingSessionRow>(
    `SELECT * FROM onboarding_sessions ORDER BY created_at, id`,
  );
  return r.rows;
}

export async function getOnboardingSession(
  client: SessionQueryClient,
  sessionId: string,
): Promise<OnboardingSessionRow> {
  const r = await client.query<OnboardingSessionRow>(
    `SELECT * FROM onboarding_sessions WHERE id = $1::uuid`,
    [sessionId],
  );
  const row = r.rows[0];
  if (!row) throw new ApiException(403, "permission_denied", "Permission is not granted.");
  return row;
}

export async function createOnboardingSession(
  client: SessionQueryClient,
  input: OnboardingSessionCreateInput,
): Promise<OnboardingSessionRow> {
  await currentActor(client); // actor derived server-side; no client actor/tenant/owner
  try {
    // no client tenant_id/owner/status/revision; trigger + RLS set server values; NO canonical write
    const r = await client.query<OnboardingSessionRow>(
      `INSERT INTO onboarding_sessions (scope_type, scope_id, organisation_id, draft_content)
       VALUES ($1, $2::uuid, $3::uuid, COALESCE($4::jsonb, '{}'::jsonb))
       RETURNING *`,
      [
        input.scopeType,
        input.scopeType === "tenant" ? null : (input.scopeId ?? null),
        input.organisationId ?? null,
        JSON.stringify(input.draftContent ?? {}),
      ],
    );
    return r.rows[0];
  } catch (error) {
    rethrowOnboarding(error);
  }
}

const DRAFT_EDITABLE = new Set(["draft", "in_progress", "saved", "clarification_required"]);

export async function updateOnboardingDraft(
  client: SessionQueryClient,
  sessionId: string,
  input: OnboardingDraftUpdateInput,
): Promise<OnboardingSessionRow> {
  await currentActor(client);
  const scope = await getSessionScope(client, sessionId);
  if (!DRAFT_EDITABLE.has(scope.status))
    throw new ApiException(400, "onboarding_validation", "Onboarding session not editable.");

  const sets: string[] = [
    `draft_content = $1::jsonb`,
    `revision = revision + 1`,
    `updated_at = now()`,
  ];
  const params: unknown[] = [JSON.stringify(input.draftContent)];
  let i = 1;
  if (input.scopeType !== undefined) {
    i += 1;
    params.push(input.scopeType);
    sets.push(`scope_type = $${i}`);
    i += 1;
    params.push(input.scopeType === "tenant" ? null : (input.scopeId ?? null));
    sets.push(`scope_id = $${i}::uuid`);
  }
  params.push(sessionId);
  params.push(input.expectedRevision);
  try {
    // optimistic concurrency + transaction; @RLS + trigger reject stale/no-permission; NO canonical mutation; NO owner/tenant change
    const r = await client.query<OnboardingSessionRow>(
      `UPDATE onboarding_sessions
          SET ${sets.join(", ")}
        WHERE id = $${params.length - 1}::uuid
          AND revision = $${params.length}
        RETURNING *`,
      params,
    );
    if (!r.rows[0])
      throw new ApiException(
        409,
        "onboarding_conflict",
        "Onboarding revision conflict; reload and retry.",
      );
    return r.rows[0];
  } catch (error) {
    if (error instanceof ApiException) throw error;
    rethrowOnboarding(error);
  }
}

export async function saveOnboardingDraft(
  client: SessionQueryClient,
  sessionId: string,
  expectedRevision: number,
  draftContent?: Record<string, unknown>,
): Promise<OnboardingSessionRow> {
  if (!draftContent) {
    const cur = await getOnboardingSession(client, sessionId);
    return updateOnboardingDraft(client, sessionId, {
      draftContent: (cur.draft_content as Record<string, unknown>) ?? {},
      expectedRevision,
    });
  }
  return updateOnboardingDraft(client, sessionId, { draftContent, expectedRevision });
}

export async function submitOnboardingRevision(
  client: SessionQueryClient,
  sessionId: string,
  input: OnboardingSubmitInput,
): Promise<{ revisionId: string; session: OnboardingSessionRow }> {
  await currentActor(client);
  const scope = await getSessionScope(client, sessionId);
  // WP02 A-WP02-04: @workflow.submit; membership + scope alone insufficient; service + DB; no canonical; no activation
  await requireWorkflowPermission(
    client,
    "workflow.submit",
    scope.scopeType,
    scope.scopeType === "tenant" ? null : scope.scopeId,
  );
  try {
    // atomic one-transaction + SELECT FOR UPDATE + revision check + append-only snapshot + status; WP01 + WP02 DB; NO approval; NO activation
    const r = await client.query<{ id: string }>(
      `SELECT bomi.onboarding_submit_revision(bomi.current_tenant_id(), $1::uuid, $2::bigint) AS id`,
      [sessionId, input.expectedRevision],
    );
    const revisionId = r.rows[0]?.id;
    if (!revisionId)
      throw new ApiException(
        409,
        "onboarding_conflict",
        "Onboarding revision conflict; reload and retry.",
      );
    const session = await getOnboardingSession(client, sessionId);
    return { revisionId, session };
  } catch (error) {
    if (error instanceof ApiException) throw error;
    rethrowOnboarding(error);
  }
}

export async function listOnboardingRevisions(
  client: SessionQueryClient,
  sessionId: string,
  kind?: "draft" | "submitted",
) {
  const r = await client.query(
    `SELECT * FROM onboarding_revisions
      WHERE session_id = $1::uuid ${kind ? "AND kind = $2" : ""}
      ORDER BY kind, revision_number`,
    kind ? [sessionId, kind] : [sessionId],
  );
  return r.rows;
}

export async function listSubmittedRevisions(client: SessionQueryClient, sessionId: string) {
  await getOnboardingSession(client, sessionId);
  const scope = await getSessionScope(client, sessionId);
  const mayList =
    (await permissionGranted(client, {
      table: "workflow_permission_grants",
      permissionCode: "workflow.approve",
      scopeType: scope.scopeType,
      scopeId: scope.scopeType === "tenant" ? null : scope.scopeId,
    })) ||
    (scope.scopeType !== "tenant" &&
      (await permissionGranted(client, {
        table: "workflow_permission_grants",
        permissionCode: "workflow.approve",
        scopeType: "tenant",
        scopeId: null,
      }))) ||
    (await permissionGranted(client, {
      table: "workflow_permission_grants",
      permissionCode: "workflow.submit",
      scopeType: scope.scopeType,
      scopeId: scope.scopeType === "tenant" ? null : scope.scopeId,
    })) ||
    (scope.scopeType !== "tenant" &&
      (await permissionGranted(client, {
        table: "workflow_permission_grants",
        permissionCode: "workflow.submit",
        scopeType: "tenant",
        scopeId: null,
      })));
  const actor = await currentActor(client);
  if (!mayList && scope.owner !== actor) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  const r = await client.query(
    `SELECT id, session_id, revision_number, kind, content, submitted_by, submitted_at, created_at
       FROM onboarding_revisions
      WHERE session_id = $1::uuid
        AND kind = 'submitted'
        AND tenant_id = bomi.current_tenant_id()
      ORDER BY revision_number DESC, id`,
    [sessionId],
  );
  return r.rows;
}

// ---- Draft revision management (kind=draft editable; kind=submitted append-only NOT created here) ----
export async function createDraftRevision(
  client: SessionQueryClient,
  sessionId: string,
  content?: Record<string, unknown>,
) {
  await currentActor(client);
  try {
    const r = await client.query(
      `INSERT INTO onboarding_revisions (tenant_id, session_id, revision_number, kind, content)
       SELECT bomi.current_tenant_id(), $1::uuid,
              COALESCE((SELECT max(revision_number) FROM onboarding_revisions WHERE session_id = $1::uuid AND kind='draft'),0)+1,
              'draft', COALESCE($2::jsonb,'{}'::jsonb)
       RETURNING *`,
      [sessionId, JSON.stringify(content ?? {})],
    );
    return r.rows[0];
  } catch (error) {
    rethrowOnboarding(error);
  }
}

export async function updateDraftRevision(
  client: SessionQueryClient,
  sessionId: string,
  revisionId: string,
  content: Record<string, unknown>,
) {
  await currentActor(client);
  try {
    // WP01 trigger rejects kind='submitted' + non-content changes; append-only; @RLS; no canonical
    const r = await client.query(
      `UPDATE onboarding_revisions SET content = $3::jsonb
        WHERE id = $2::uuid AND session_id = $1::uuid AND kind='draft'
        RETURNING *`,
      [sessionId, revisionId, JSON.stringify(content)],
    );
    if (!r.rows[0]) throw new ApiException(403, "permission_denied", "Permission is not granted.");
    return r.rows[0];
  } catch (error) {
    if (error instanceof ApiException) throw error;
    rethrowOnboarding(error);
  }
}

// ---- Source + provenance (append-only; server-derived submitted_by/at; no client injection; evidence metadata no proof) ----
export async function addOnboardingSource(
  client: SessionQueryClient,
  sessionId: string,
  input: OnboardingSourceCreateInput,
) {
  await currentActor(client);
  try {
    const r = await client.query(
      `INSERT INTO onboarding_sources (tenant_id, session_id, revision_id, source_type, source_scope, source_reference, source_supplier, evidence_object_id)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, $6, $7::uuid)
       RETURNING *`,
      [
        sessionId,
        input.revisionId ?? null,
        input.sourceType,
        input.sourceScope ?? null,
        input.sourceReference ?? null,
        input.sourceSupplier ?? null,
        input.evidenceObjectId ?? null,
      ],
    );
    return r.rows[0];
  } catch (error) {
    rethrowOnboarding(error);
  }
}

export async function listOnboardingSources(client: SessionQueryClient, sessionId: string) {
  const r = await client.query(
    `SELECT * FROM onboarding_sources WHERE session_id = $1::uuid ORDER BY submitted_at, id`,
    [sessionId],
  );
  return r.rows;
}

// ---- Canonical organisation + location references (read existing + reference; NO create/duplicate/overwrite canonical) ----
export async function addOnboardingReference(
  client: SessionQueryClient,
  sessionId: string,
  input: OnboardingReferenceCreateInput,
) {
  await currentActor(client);
  try {
    const r = await client.query(
      `INSERT INTO onboarding_references (tenant_id, session_id, reference_type, reference_id, reference_state, unresolved_detail)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3::uuid, $4, $5)
       RETURNING *`,
      [
        sessionId,
        input.referenceType,
        input.referenceId ?? null,
        input.referenceState,
        input.unresolvedDetail ?? null,
      ],
    );
    return r.rows[0];
  } catch (error) {
    rethrowOnboarding(error);
  }
}

export async function listOnboardingReferences(client: SessionQueryClient, sessionId: string) {
  const r = await client.query(
    `SELECT * FROM onboarding_references WHERE session_id = $1::uuid ORDER BY created_at, id`,
    [sessionId],
  );
  return r.rows;
}

export async function listCanonicalOrganisations(client: SessionQueryClient) {
  const r = await client.query(`SELECT id, name, status FROM organisations ORDER BY name, id`);
  return r.rows;
}

export async function listCanonicalLocations(client: SessionQueryClient) {
  const r = await client.query(
    `SELECT l.id,
            l.name,
            l.status,
            b.name AS business_name
       FROM locations AS l
       JOIN branches AS br
         ON br.tenant_id = l.tenant_id
        AND br.id = l.branch_id
       JOIN businesses AS b
         ON b.tenant_id = l.tenant_id
        AND b.id = br.business_id
      WHERE l.tenant_id = bomi.current_tenant_id()
      ORDER BY b.name, l.name, l.id`,
  );
  return r.rows;
}

// ---- Review + decision history (append-only; no-self-approval; authorised @workflow.approve; no activation) ----
const REVIEWABLE = new Set(["submitted", "under_validation", "verified", "reviewed"]);

export async function submitOnboardingReview(
  client: SessionQueryClient,
  sessionId: string,
  input: OnboardingReviewCreateInput,
) {
  if (input.decision !== "approve" && !(input.reason && input.reason.length > 0))
    throw new ApiException(
      400,
      "onboarding_validation",
      "reason required for reject + request-clarification.",
    );
  const actor = await currentActor(client);
  const scope = await getSessionScope(client, sessionId);
  if (!REVIEWABLE.has(scope.status))
    throw new ApiException(400, "onboarding_validation", "Session not reviewable.");

  // reviewed revision must be submitted + belong to session + not self-submitted (no-self-approval); service + DB
  const rev = await client.query<{ kind: string; submitted_by: string | null }>(
    `SELECT kind, submitted_by FROM onboarding_revisions WHERE id = $1::uuid AND session_id = $2::uuid`,
    [input.revisionId, sessionId],
  );
  const r0 = rev.rows[0];
  if (!r0 || r0.kind !== "submitted")
    throw new ApiException(
      400,
      "onboarding_validation",
      "Only submitted revisions can be reviewed.",
    );
  if (r0.submitted_by === actor || scope.owner === actor)
    throw new ApiException(
      403,
      "no_self_approval",
      "No self-approval; reviewer cannot review own submission/session.",
    );

  // WP02 A-WP02-03: explicit exact-scope @workflow.approve incl @tenant,null; ordinary membership insufficient; no @access.manage_grants; service + DB
  await requireWorkflowPermission(
    client,
    "workflow.approve",
    scope.scopeType,
    scope.scopeType === "tenant" ? null : scope.scopeId,
  );

  try {
    // append-only review; reviewer = current actor server-side; no-self; WP01 DB trigger + RLS; reason; no activation; no canonical
    const r = await client.query(
      `INSERT INTO onboarding_reviews (tenant_id, session_id, revision_id, decision, reason)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4)
       RETURNING *`,
      [sessionId, input.revisionId, input.decision, input.reason ?? null],
    );
    if (input.decision === "approve") {
      await client.query(
        `UPDATE onboarding_sessions
            SET status = 'approved', revision = revision + 1, updated_at = now()
          WHERE id = $1::uuid
            AND status IN ('submitted', 'under_validation', 'verified', 'reviewed')`,
        [sessionId],
      );
    }
    return r.rows[0];
  } catch (error) {
    rethrowOnboarding(error);
  }
}

// A-WP02-02 explicit server-validated transition; no auto; no @activated; no canonical. WP01 @onboarding_session_transition.
export async function transitionOnboardingSession(
  client: SessionQueryClient,
  sessionId: string,
  input: { expectedRevision: number; status: string },
): Promise<OnboardingSessionRow> {
  await currentActor(client);
  try {
    const r = await client.query<OnboardingSessionRow>(
      `UPDATE onboarding_sessions
          SET status = $1, revision = revision + 1, updated_at = now()
        WHERE id = $2::uuid AND revision = $3
        RETURNING *`,
      [input.status, sessionId, input.expectedRevision],
    );
    if (!r.rows[0]) throw new ApiException(409, "onboarding_conflict", "Onboarding revision conflict; reload and retry.");
    return r.rows[0];
  } catch (error) { if (error instanceof ApiException) throw error; rethrowOnboarding(error); }
}

export async function listOnboardingReviews(
  client: SessionQueryClient,
  sessionId: string,
  revisionId?: string,
) {
  const r = await client.query(
    `SELECT * FROM onboarding_reviews WHERE session_id = $1::uuid ${revisionId ? "AND revision_id = $2::uuid" : ""} ORDER BY reviewed_at, id`,
    revisionId ? [sessionId, revisionId] : [sessionId],
  );
  return r.rows;
}

const OWNER_TRANSFER_BLOCKED = new Set(["activated", "archived"]);

export async function listOnboardingOwnerTransfers(client: SessionQueryClient, sessionId: string) {
  await getOnboardingSession(client, sessionId);
  const r = await client.query(
    `SELECT *
       FROM onboarding_session_owner_transfers
      WHERE session_id = $1::uuid
      ORDER BY created_at DESC, id DESC`,
    [sessionId],
  );
  return r.rows;
}

export async function transferOnboardingSessionOwner(
  client: SessionQueryClient,
  sessionId: string,
  input: OnboardingOwnerTransferInput,
): Promise<OnboardingSessionRow> {
  const actor = await currentActor(client);
  await requirePermission(client, {
    table: "access_permission_grants",
    permissionCode: "access.manage_grants",
    scopeType: "tenant",
    scopeId: null,
  });
  const session = await getOnboardingSession(client, sessionId);
  if (OWNER_TRANSFER_BLOCKED.has(String(session.status))) {
    throw new ApiException(
      400,
      "onboarding_validation",
      "Owner cannot be transferred on activated or archived sessions.",
    );
  }
  if (session.owner_user_account_id === input.newOwnerUserAccountId) {
    throw new ApiException(
      400,
      "onboarding_validation",
      "That member is already the session owner.",
    );
  }

  const draftBase =
    session.draft_content && typeof session.draft_content === "object" && !Array.isArray(session.draft_content)
      ? { ...(session.draft_content as Record<string, unknown>) }
      : {};
  if (input.ownerContact) {
    draftBase.ownerContact = input.ownerContact;
  }

  await client.query(`SELECT set_config('bomi.onboarding_owner_transfer', 'open', true)`);
  try {
    await client.query(
      `INSERT INTO onboarding_session_owner_transfers (
         tenant_id, session_id, previous_owner_user_account_id, new_owner_user_account_id,
         reason, changed_by_user_account_id, owner_contact_snapshot
       ) VALUES (
         bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, $5::uuid, $6::jsonb
       )`,
      [
        sessionId,
        session.owner_user_account_id,
        input.newOwnerUserAccountId,
        input.reason,
        actor,
        JSON.stringify(input.ownerContact ?? {}),
      ],
    );
    const r = await client.query<OnboardingSessionRow>(
      `UPDATE onboarding_sessions
          SET owner_user_account_id = $1::uuid,
              draft_content = $2::jsonb,
              revision = revision + 1,
              updated_at = now()
        WHERE id = $3::uuid
          AND revision = $4
        RETURNING *`,
      [input.newOwnerUserAccountId, JSON.stringify(draftBase), sessionId, input.expectedRevision],
    );
    if (!r.rows[0]) {
      throw new ApiException(
        409,
        "onboarding_conflict",
        "Onboarding revision conflict; reload and retry.",
      );
    }
    return r.rows[0];
  } catch (error) {
    if (error instanceof ApiException) throw error;
    rethrowOnboarding(error);
  } finally {
    await client.query(`SELECT set_config('bomi.onboarding_owner_transfer', '', true)`);
  }
}

export async function listOnboardingAudit(client: SessionQueryClient, sessionId: string) {
  const scope = await getSessionScope(client, sessionId);
  const mayReadTenantAudit = await permissionGranted(client, {
    table: "access_permission_grants",
    permissionCode: "audit.read",
    scopeType: "tenant",
    scopeId: null,
  });
  const mayReviewSession = await permissionGranted(client, {
    table: "workflow_permission_grants",
    permissionCode: "workflow.approve",
    scopeType: scope.scopeType,
    scopeId: scope.scopeType === "tenant" ? null : scope.scopeId,
  });
  const maySubmitSession = await permissionGranted(client, {
    table: "workflow_permission_grants",
    permissionCode: "workflow.submit",
    scopeType: scope.scopeType,
    scopeId: scope.scopeType === "tenant" ? null : scope.scopeId,
  });
  if (!mayReadTenantAudit && !mayReviewSession && !maySubmitSession) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  const r = await client.query(
    `SELECT id, actor_user_account_id, action, object_type, object_id, occurred_at, payload
       FROM audit_events
      WHERE object_type LIKE 'onboarding_%' AND (object_id = $1::uuid OR payload->>'session_id' = $1::text)
      ORDER BY occurred_at, id`,
    [sessionId],
  );
  return r.rows;
}

import { createHash, randomBytes } from "node:crypto";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import { requirePermission } from "../../organisation/application/require-permission";
import type {
  FormDraftUpdateInput,
  FormInstanceCreateInput,
  FormPublicSubmitInput,
  FormReviewInput,
  FormShareInput,
  FormSubmitInput,
  FormVoidInput,
} from "@bomi/validation";

export interface FormRow {
  id: string;
  tenant_id: string;
  template_code: string;
  template_version: number;
  scope_type: string;
  scope_id: string | null;
  status: string;
  revision: number;
  data: unknown;
  subtotal: string | null;
  tax: string | null;
  total: string | null;
  currency: string | null;
  submitter_name: string | null;
  submitter_phone: string | null;
  submitted_by: string | null;
  submitted_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_reason: string | null;
  channel: string;
  workflow_task_id: string | null;
  void_reason: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
}

const dbCode = (e: unknown): string | undefined =>
  typeof e === "object" && e && "code" in e ? String((e as { code?: unknown }).code) : undefined;

function rethrowForm(error: unknown): never {
  const code = dbCode(error);
  if (code === "42501")
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  if (code === "40001")
    throw new ApiException(409, "form_conflict", "Form revision conflict; reload and retry.");
  if (code === "23505")
    throw new ApiException(409, "form_conflict", "A conflicting form already exists.");
  if (code === "23514" || code === "23503" || code === "22P02" || code === "22023")
    throw new ApiException(400, "form_validation", "Form request is not valid.");
  throw error;
}

async function currentActor(client: SessionQueryClient): Promise<string> {
  const r = await client.query<{ actor: string | null }>(
    "SELECT bomi.current_user_account_id() AS actor",
  );
  const actor = r.rows[0]?.actor;
  if (!actor) throw new ApiException(403, "permission_denied", "Permission is not granted.");
  return actor;
}

export function hashPublicToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function listTemplates(client: SessionQueryClient) {
  const r = await client.query(
    `SELECT id, code, version, title, industry, status, schema, print_layout, created_at
       FROM form_templates
      WHERE status = 'active'
        AND (tenant_id IS NULL OR tenant_id = bomi.current_tenant_id())
      ORDER BY code, version DESC`,
  );
  return r.rows;
}

export async function listForms(
  client: SessionQueryClient,
  filters: { status?: string; scopeType?: string; scopeId?: string; templateCode?: string } = {},
) {
  const where: string[] = ["tenant_id = bomi.current_tenant_id()"];
  const params: unknown[] = [];
  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}`);
  }
  if (filters.scopeType) {
    params.push(filters.scopeType);
    where.push(`scope_type = $${params.length}`);
  }
  if (filters.scopeId) {
    params.push(filters.scopeId);
    where.push(`scope_id = $${params.length}::uuid`);
  }
  if (filters.templateCode) {
    params.push(filters.templateCode);
    where.push(`template_code = $${params.length}`);
  }
  const r = await client.query<FormRow>(
    `SELECT * FROM form_instances WHERE ${where.join(" AND ")} ORDER BY created_at DESC, id LIMIT 200`,
    params,
  );
  return r.rows;
}

export async function getForm(client: SessionQueryClient, id: string): Promise<FormRow> {
  const r = await client.query<FormRow>("SELECT * FROM form_instances WHERE id = $1::uuid", [id]);
  const row = r.rows[0];
  if (!row) throw new ApiException(403, "permission_denied", "Permission is not granted.");
  return row;
}

export async function createForm(
  client: SessionQueryClient,
  input: FormInstanceCreateInput,
): Promise<FormRow> {
  await currentActor(client);
  await requirePermission(client, {
    table: "workflow_permission_grants",
    permissionCode: "workflow.submit",
    scopeType: input.scopeType,
    scopeId: input.scopeType === "tenant" ? null : input.scopeId,
  });
  try {
    const tpl = await client.query<{ id: string; code: string; version: number }>(
      `SELECT id, code, version FROM form_templates
        WHERE code = $1 AND status = 'active'
          AND (tenant_id IS NULL OR tenant_id = bomi.current_tenant_id())
          AND ($2::int IS NULL OR version = $2::int)
        ORDER BY version DESC LIMIT 1`,
      [input.templateCode, input.templateVersion ?? null],
    );
    const template = tpl.rows[0];
    if (!template)
      throw new ApiException(400, "form_template_not_found", "Form template is not available.");
    const r = await client.query<FormRow>(
      `INSERT INTO form_instances
         (template_id, template_code, template_version, scope_type, scope_id, data, subtotal, tax, total, currency)
       VALUES ($1::uuid, $2, $3, $4, $5::uuid, $6::jsonb, $7, $8, $9, $10)
       RETURNING *`,
      [
        template.id,
        template.code,
        template.version,
        input.scopeType,
        input.scopeType === "tenant" ? null : input.scopeId,
        JSON.stringify(input.data),
        input.totals?.subtotal ?? null,
        input.totals?.tax ?? null,
        input.totals?.total ?? null,
        input.totals?.currency ?? null,
      ],
    );
    return r.rows[0];
  } catch (error) {
    if (error instanceof ApiException) throw error;
    rethrowForm(error);
  }
}

export async function updateDraft(
  client: SessionQueryClient,
  id: string,
  input: FormDraftUpdateInput,
): Promise<FormRow> {
  await currentActor(client);
  try {
    const sets = ["data = $3::jsonb"];
    const params: unknown[] = [id, input.expectedRevision, JSON.stringify(input.data)];
    if (input.totals) {
      if (input.totals.subtotal !== undefined) {
        params.push(input.totals.subtotal);
        sets.push(`subtotal = $${params.length}`);
      }
      if (input.totals.tax !== undefined) {
        params.push(input.totals.tax);
        sets.push(`tax = $${params.length}`);
      }
      if (input.totals.total !== undefined) {
        params.push(input.totals.total);
        sets.push(`total = $${params.length}`);
      }
      if (input.totals.currency !== undefined) {
        params.push(input.totals.currency);
        sets.push(`currency = $${params.length}`);
      }
    }
    const r = await client.query<FormRow>(
      `UPDATE form_instances SET ${sets.join(", ")}
        WHERE id = $1::uuid AND revision = $2 AND status IN ('draft','clarification_required')
        RETURNING *`,
      params,
    );
    if (!r.rows[0])
      throw new ApiException(409, "form_conflict", "Form revision conflict; reload and retry.");
    return r.rows[0];
  } catch (error) {
    if (error instanceof ApiException) throw error;
    rethrowForm(error);
  }
}

export async function submitForm(
  client: SessionQueryClient,
  id: string,
  input: FormSubmitInput,
): Promise<FormRow> {
  const actor = await currentActor(client);
  const form = await getForm(client, id);
  await requirePermission(client, {
    table: "workflow_permission_grants",
    permissionCode: "workflow.submit",
    scopeType: form.scope_type as
      "tenant" | "legal_entity" | "business" | "brand" | "branch" | "location",
    scopeId: form.scope_id,
  });
  try {
    const r = await client.query<FormRow>(
      `UPDATE form_instances
          SET status='submitted', submitted_by=$3::uuid, submitted_at=now(),
              reviewed_by=NULL, reviewed_at=NULL, review_reason=NULL
        WHERE id=$1::uuid AND revision=$2 AND status IN ('draft','clarification_required')
        RETURNING *`,
      [id, input.expectedRevision, actor],
    );
    if (!r.rows[0])
      throw new ApiException(409, "form_conflict", "Form revision conflict; reload and retry.");
    return r.rows[0];
  } catch (error) {
    if (error instanceof ApiException) throw error;
    rethrowForm(error);
  }
}

export async function reviewForm(
  client: SessionQueryClient,
  id: string,
  input: FormReviewInput,
): Promise<FormRow> {
  const actor = await currentActor(client);
  const form = await getForm(client, id);
  if (!["submitted", "under_review"].includes(form.status)) {
    throw new ApiException(400, "form_validation", "Form is not open for review.");
  }
  if (form.submitted_by === actor || form.created_by === actor) {
    throw new ApiException(403, "no_self_approval", "The submitter cannot review the form.");
  }
  await requirePermission(client, {
    table: "workflow_permission_grants",
    permissionCode: "workflow.approve",
    scopeType: form.scope_type as
      "tenant" | "legal_entity" | "business" | "brand" | "branch" | "location",
    scopeId: form.scope_id,
  });
  const status =
    input.decision === "approve"
      ? "approved"
      : input.decision === "reject"
        ? "rejected"
        : "clarification_required";
  try {
    const r = await client.query<FormRow>(
      `UPDATE form_instances
          SET status=$3, reviewed_by=$4::uuid, reviewed_at=now(), review_reason=$5,
              approved_by = CASE WHEN $3='approved' THEN $4::uuid ELSE approved_by END,
              approved_at = CASE WHEN $3='approved' THEN now() ELSE approved_at END
        WHERE id=$1::uuid AND revision=$2 AND status IN ('submitted','under_review')
        RETURNING *`,
      [id, input.expectedRevision, status, actor, input.reason ?? null],
    );
    if (!r.rows[0])
      throw new ApiException(409, "form_conflict", "Form revision conflict; reload and retry.");
    return r.rows[0];
  } catch (error) {
    if (error instanceof ApiException) throw error;
    rethrowForm(error);
  }
}

export async function voidForm(
  client: SessionQueryClient,
  id: string,
  input: FormVoidInput,
): Promise<FormRow> {
  await currentActor(client);
  const form = await getForm(client, id);
  await requirePermission(client, {
    table: "workflow_permission_grants",
    permissionCode: "workflow.approve",
    scopeType: form.scope_type as
      "tenant" | "legal_entity" | "business" | "brand" | "branch" | "location",
    scopeId: form.scope_id,
  });
  try {
    const r = await client.query<FormRow>(
      `UPDATE form_instances SET status='void', void_reason=$3
        WHERE id=$1::uuid AND revision=$2 AND status <> 'void'
        RETURNING *`,
      [id, input.expectedRevision, input.reason],
    );
    if (!r.rows[0])
      throw new ApiException(409, "form_conflict", "Form revision conflict; reload and retry.");
    return r.rows[0];
  } catch (error) {
    if (error instanceof ApiException) throw error;
    rethrowForm(error);
  }
}

export async function shareForm(
  client: SessionQueryClient,
  id: string,
  input: FormShareInput,
): Promise<{ token: string; path: string; expiresAt: string }> {
  await currentActor(client);
  const form = await getForm(client, id);
  if (!["draft", "clarification_required"].includes(form.status)) {
    throw new ApiException(400, "form_validation", "Only draft forms can be shared for filling.");
  }
  await requirePermission(client, {
    table: "workflow_permission_grants",
    permissionCode: "workflow.submit",
    scopeType: form.scope_type as
      "tenant" | "legal_entity" | "business" | "brand" | "branch" | "location",
    scopeId: form.scope_id,
  });
  const token = randomBytes(32).toString("base64url");
  const hash = hashPublicToken(token);
  try {
    const r = await client.query<{ token_expires_at: string }>(
      `UPDATE form_instances
          SET public_token_hash=$3, token_expires_at = now() + ($4 || ' days')::interval
        WHERE id=$1::uuid AND revision=$2 AND status IN ('draft','clarification_required')
        RETURNING token_expires_at`,
      [id, form.revision, hash, String(input.expiresInDays)],
    );
    if (!r.rows[0])
      throw new ApiException(409, "form_conflict", "Form revision conflict; reload and retry.");
    return { token, path: `/f/${token}`, expiresAt: r.rows[0].token_expires_at };
  } catch (error) {
    if (error instanceof ApiException) throw error;
    rethrowForm(error);
  }
}

export async function publicGetForm(client: SessionQueryClient, token: string) {
  const r = await client.query(`SELECT * FROM bomi.form_public_get($1)`, [hashPublicToken(token)]);
  const row = r.rows[0];
  if (!row)
    throw new ApiException(403, "form_link_invalid", "This form link is invalid or has expired.");
  return row;
}

export async function publicSubmitForm(
  client: SessionQueryClient,
  token: string,
  input: FormPublicSubmitInput,
): Promise<{ id: string }> {
  try {
    const r = await client.query<{ id: string }>(
      `SELECT bomi.form_public_submit($1, $2::jsonb, $3, $4) AS id`,
      [
        hashPublicToken(token),
        JSON.stringify(input.data),
        input.submitterName,
        input.submitterPhone ?? null,
      ],
    );
    return { id: r.rows[0]?.id };
  } catch (error) {
    const code = dbCode(error);
    if (code === "42501")
      throw new ApiException(403, "form_link_invalid", "This form link is invalid or has expired.");
    rethrowForm(error);
  }
}

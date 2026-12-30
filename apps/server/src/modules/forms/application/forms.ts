import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import { requirePermission } from "../../organisation/application/require-permission";
import type {
  ExpenseVendorCreateInput,
  FormDraftUpdateInput,
  FormInstanceCreateInput,
  FormMemberShareInput,
  FormPublicSubmitInput,
  FormReviewInput,
  FormShareInput,
  FormSubmitInput,
  FormVoidInput,
  FormEvidenceAttachInput,
} from "@bomi/validation";
import {
  dailyExpenseBreakdownRows,
  dailyExpenseParentLineTotal,
  dailyExpenseRowInItemizedMode,
  dailyExpenseRowIsPaid,
  dailyExpenseRowValidationIssues,
  normalizeDailyExpenseItems,
  normalizeDailyExpenseParentRow,
} from "@bomi/validation";
import { operatingBusinessListSql } from "../../organisation/application/operating-business-list-filter";
import { formRequiresCanonicalPosting } from "./canonical-posting/constants";
import { listDocumentLinksForForm } from "./canonical-posting/document-links";
import { postCanonicalForm } from "./canonical-posting/post-canonical-form";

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
  creator_name?: string | null;
  creator_email?: string | null;
  creator_position?: string | null;
  creator_department?: string | null;
  creator_supabase_user_id?: string | null;
  [key: string]: unknown;
}

interface CreatorProfileRow extends Record<string, unknown> {
  user_account_id: string;
  legal_name: string | null;
  position_name: string | null;
  department_name: string | null;
  supabase_user_id: string | null;
}

const dbCode = (e: unknown): string | undefined =>
  typeof e === "object" && e && "code" in e ? String((e as { code?: unknown }).code) : undefined;

async function creatorProfileMap(
  client: SessionQueryClient,
  ids: string[],
): Promise<Map<string, CreatorProfileRow> | null> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const present = await client.query<{ present: boolean }>(
    `SELECT to_regprocedure('bomi.form_creator_profiles(uuid[])') IS NOT NULL AS present`,
  );
  if (!present.rows[0]?.present) return null;
  const profiles = await client.query<CreatorProfileRow>(
    `SELECT user_account_id::text,
            legal_name,
            position_name,
            department_name,
            supabase_user_id::text
       FROM bomi.form_creator_profiles($1::uuid[])`,
    [unique],
  );
  return new Map(profiles.rows.map((row) => [row.user_account_id, row]));
}

function memberLabel(legalName: string | null | undefined, fallback?: string | null): string {
  const name = legalName?.trim();
  if (name) return name;
  const existing = fallback?.trim();
  if (existing && !/^Team member [0-9a-f]{8}$/i.test(existing)) return existing;
  return "Team member";
}

async function functionPresent(client: SessionQueryClient, signature: string): Promise<boolean> {
  const present = await client.query<{ present: boolean }>(
    `SELECT to_regprocedure($1) IS NOT NULL AS present`,
    [signature],
  );
  return present.rows[0]?.present === true;
}

async function attachCreatorProfiles(
  client: SessionQueryClient,
  rows: FormRow[],
): Promise<FormRow[]> {
  if (rows.length === 0) return rows;
  const byId = await creatorProfileMap(
    client,
    rows.map((row) => row.created_by),
  );
  if (!byId) return rows;
  return rows.map((row) => {
    const profile = byId.get(row.created_by);
    return {
      ...row,
      creator_name: profile?.legal_name ?? null,
      creator_position: profile?.position_name ?? null,
      creator_department: profile?.department_name ?? null,
      creator_supabase_user_id: profile?.supabase_user_id ?? null,
      creator_email: row.creator_email ?? null,
    };
  });
}

function rethrowForm(error: unknown): never {
  const code = dbCode(error);
  const message = error instanceof Error ? error.message : "";
  if (code === "42501" && message.includes("paid daily expense")) {
    throw new ApiException(
      409,
      "daily_expense_row_locked",
      "A paid row is locked. It cannot be changed or removed.",
    );
  }
  if (
    code === "42501" &&
    (message.includes("purchase date cannot change") ||
      message.includes("serial number cannot change") ||
      message.includes("serial must be regenerated"))
  ) {
    throw new ApiException(
      400,
      "daily_expense_fixed",
      "The daily expense serial and purchase date cannot be changed.",
    );
  }
  const constraint =
    typeof error === "object" && error && "constraint" in error
      ? String((error as { constraint?: unknown }).constraint)
      : "";
  if (code === "23505" && constraint === "form_instances_daily_expense_one_per_day") {
    throw new ApiException(
      409,
      "daily_expense_exists",
      "A daily expense form already exists for this date. Open it and add a line instead.",
    );
  }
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

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeDailySerial(day: string): string {
  return `DE-${day.replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function dailyItemRows(data: unknown): Array<Record<string, unknown>> | null {
  if (typeof data !== "object" || data === null) return null;
  const items = (data as { items?: unknown }).items;
  if (!Array.isArray(items)) return null;
  return items.map((item) =>
    typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {},
  );
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function dailyExpenseExistsMessage(status: string): string {
  if (status === "approved") {
    return "A daily expense form for this date is already approved and locked. A second form for the same date is not allowed.";
  }
  if (status === "submitted" || status === "under_review") {
    return "A daily expense form for this date is already awaiting review. Ask the reviewer to return it if a line must be added.";
  }
  if (status === "rejected") {
    return "A daily expense form for this date was rejected. Void it before creating another form for that date.";
  }
  return "A daily expense form already exists for this date. Open it and add a line instead.";
}

function assertDailyExpensePurchaseDate(purchaseDate: string): void {
  if (!purchaseDate) {
    throw new ApiException(400, "daily_expense_date", "Use a real purchase date.");
  }
  const requestedMs = Date.parse(`${purchaseDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso()}T00:00:00Z`);
  if (
    !Number.isFinite(requestedMs) ||
    new Date(requestedMs).toISOString().slice(0, 10) !== purchaseDate
  ) {
    throw new ApiException(400, "daily_expense_date", "Use a real purchase date.");
  }
  if (requestedMs > todayMs + ONE_DAY_MS) {
    throw new ApiException(
      400,
      "daily_expense_future",
      "A daily expense form cannot be created for a future date.",
    );
  }
}

function mergeDailyExpenseDraftData(
  previous: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  const requested =
    typeof incoming.purchaseDate === "string" ? incoming.purchaseDate.trim() : "";
  const previousDate =
    typeof previous.purchaseDate === "string" ? previous.purchaseDate.trim() : "";
  const purchaseDate = requested || previousDate || todayIso();
  assertDailyExpensePurchaseDate(purchaseDate);
  const next: Record<string, unknown> = { ...incoming, purchaseDate };
  if (purchaseDate !== previousDate) {
    next.serial = makeDailySerial(purchaseDate);
  } else if (typeof previous.serial === "string" && previous.serial.trim()) {
    next.serial = previous.serial;
  }
  const currency =
    typeof incoming.currency === "string" && incoming.currency.trim()
      ? incoming.currency.trim()
      : typeof previous.currency === "string" && previous.currency.trim()
        ? previous.currency.trim()
        : "NGN";
  next.currency = currency;
  return next;
}

function dailyExpenseDraftData(data: Record<string, unknown>): Record<string, unknown> {
  return mergeDailyExpenseDraftData({}, data);
}

function assertDailyExpenseSubmittable(form: FormRow): void {
  const data =
    typeof form.data === "object" && form.data !== null
      ? (form.data as Record<string, unknown>)
      : {};
  const purchaseDate = typeof data.purchaseDate === "string" ? data.purchaseDate : "";
  if (!purchaseDate) {
    throw new ApiException(400, "daily_expense_date", "A purchase date is required.");
  }
  const items = dailyItemRows(data);
  if (!items || items.length === 0) {
    throw new ApiException(
      400,
      "daily_expense_empty",
      "Add at least one purchased item before submitting.",
    );
  }
  const vendorMode = data.vendorMode === "per_line" ? "per_line" : "single";
  if (vendorMode === "single") {
    const vendorName =
      typeof data.shopName === "string" && data.shopName.trim()
        ? data.shopName.trim()
        : typeof data.vendorName === "string"
          ? data.vendorName.trim()
          : "";
    if (!vendorName) {
      throw new ApiException(
        400,
        "daily_expense_vendor",
        "Choose or save the vendor for this form before submitting.",
      );
    }
    const vendorAddress =
      typeof data.shopAddress === "string" && data.shopAddress.trim()
        ? data.shopAddress.trim()
        : typeof data.vendorAddress === "string"
          ? data.vendorAddress.trim()
          : "";
    const vendorPhone =
      typeof data.vendorPhone === "string" ? data.vendorPhone.trim() : "";
    if (!vendorAddress) {
      throw new ApiException(
        400,
        "daily_expense_vendor",
        "Enter the vendor address before submitting.",
      );
    }
    if (!vendorPhone) {
      throw new ApiException(
        400,
        "daily_expense_vendor",
        "Enter the vendor phone number before submitting.",
      );
    }
  }
  let computed = 0;
  for (const [index, item] of items.entries()) {
    const label = `Line ${index + 1}`;
    const shapeIssues = dailyExpenseRowValidationIssues(item, index);
    if (shapeIssues[0]) {
      throw new ApiException(400, "daily_expense_item", shapeIssues[0].message);
    }
    if (dailyExpenseRowInItemizedMode(item)) {
      const parentDesc =
        typeof item.description === "string" ? item.description.trim() : "";
      if (
        parentDesc &&
        dailyDescriptionWordCount(parentDesc) > DAILY_EXPENSE_DESCRIPTION_MAX_WORDS
      ) {
        throw new ApiException(
          400,
          "daily_expense_item",
          `${label} summary must be ${DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words or fewer.`,
        );
      }
      for (const [childIndex, child] of dailyExpenseBreakdownRows(item).entries()) {
        const childDesc =
          typeof child.description === "string" ? child.description.trim() : "";
        if (dailyDescriptionWordCount(childDesc) > DAILY_EXPENSE_DESCRIPTION_MAX_WORDS) {
          throw new ApiException(
            400,
            "daily_expense_item",
            `${label} item ${childIndex + 1} description must be ${DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words or fewer.`,
          );
        }
      }
    } else {
      const description =
        typeof item.description === "string" ? item.description.trim() : "";
      if (dailyDescriptionWordCount(description) > DAILY_EXPENSE_DESCRIPTION_MAX_WORDS) {
        throw new ApiException(
          400,
          "daily_expense_item",
          `${label} description must be ${DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words or fewer.`,
        );
      }
    }
    if (typeof item.id !== "string" || !item.id.trim()) {
      throw new ApiException(
        400,
        "daily_expense_item",
        `${label} is missing its row id. Reload the form and save again.`,
      );
    }
    if (
      vendorMode === "per_line" &&
      !(typeof item.vendorName === "string" && item.vendorName.trim())
    ) {
      throw new ApiException(
        400,
        "daily_expense_vendor",
        `${label} needs a vendor. Choose a saved vendor or save a new one.`,
      );
    }
    if (vendorMode === "per_line") {
      const lineAddress =
        typeof item.vendorAddress === "string" ? item.vendorAddress.trim() : "";
      const linePhone = typeof item.vendorPhone === "string" ? item.vendorPhone.trim() : "";
      if (!lineAddress) {
        throw new ApiException(
          400,
          "daily_expense_vendor",
          `${label} needs the vendor address.`,
        );
      }
      if (!linePhone) {
        throw new ApiException(
          400,
          "daily_expense_vendor",
          `${label} needs the vendor phone number.`,
        );
      }
    }
    if (paidDailyRow(item)) {
      const reference =
        typeof item.transactionNumber === "string" ? item.transactionNumber.trim() : "";
      if (!reference) {
        throw new ApiException(
          400,
          "daily_expense_item",
          `${label} is marked paid but has no transaction number.`,
        );
      }
    }
    const lineTotal = dailyExpenseParentLineTotal(item);
    if (lineTotal === null) {
      throw new ApiException(
        400,
        "daily_expense_item",
        `${label} needs a valid line amount.`,
      );
    }
    computed += lineTotal;
  }
  computed = Math.round(computed * 100) / 100;
  const recorded = Number(data.total);
  if (!Number.isFinite(recorded) || Math.abs(recorded - computed) > 0.005) {
    throw new ApiException(
      400,
      "daily_expense_total",
      `The total should be ${computed.toFixed(2)}. Save the draft again before submitting.`,
    );
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function paidDailyRow(row: Record<string, unknown>): boolean {
  return dailyExpenseRowIsPaid(row);
}

function assertDailyExpensePaidRowsComplete(data: Record<string, unknown>): void {
  const items = dailyItemRows(data);
  if (!items) return;
  const vendorMode = data.vendorMode === "per_line" ? "per_line" : "single";
  if (vendorMode === "single") {
    const vendorName =
      typeof data.shopName === "string" && data.shopName.trim()
        ? data.shopName.trim()
        : typeof data.vendorName === "string"
          ? data.vendorName.trim()
          : "";
    const vendorAddress =
      typeof data.shopAddress === "string" && data.shopAddress.trim()
        ? data.shopAddress.trim()
        : typeof data.vendorAddress === "string"
          ? data.vendorAddress.trim()
          : "";
    const vendorPhone =
      typeof data.vendorPhone === "string" ? data.vendorPhone.trim() : "";
    for (const [index, item] of items.entries()) {
      if (!paidDailyRow(item)) continue;
      const label = `Line ${index + 1}`;
      if (!vendorName) {
        throw new ApiException(
          400,
          "daily_expense_vendor",
          `Choose the form vendor before marking ${label} paid.`,
        );
      }
      if (!vendorAddress) {
        throw new ApiException(
          400,
          "daily_expense_vendor",
          `Enter the vendor address before marking ${label} paid.`,
        );
      }
      if (!vendorPhone) {
        throw new ApiException(
          400,
          "daily_expense_vendor",
          `Enter the vendor phone before marking ${label} paid.`,
        );
      }
    }
  }
  for (const [index, item] of items.entries()) {
    if (!paidDailyRow(item)) continue;
    const label = `Line ${index + 1}`;
    const shapeIssues = dailyExpenseRowValidationIssues(item, index, { paidOnly: true });
    if (shapeIssues[0]) {
      throw new ApiException(400, "daily_expense_item", shapeIssues[0].message);
    }
    if (
      vendorMode === "per_line" &&
      !(typeof item.vendorName === "string" && item.vendorName.trim())
    ) {
      throw new ApiException(
        400,
        "daily_expense_vendor",
        `${label} needs a vendor before it can be marked paid.`,
      );
    }
    if (vendorMode === "per_line") {
      const lineAddress =
        typeof item.vendorAddress === "string" ? item.vendorAddress.trim() : "";
      const linePhone = typeof item.vendorPhone === "string" ? item.vendorPhone.trim() : "";
      if (!lineAddress) {
        throw new ApiException(
          400,
          "daily_expense_vendor",
          `${label} needs the vendor address before it can be marked paid.`,
        );
      }
      if (!linePhone) {
        throw new ApiException(
          400,
          "daily_expense_vendor",
          `${label} needs the vendor phone before it can be marked paid.`,
        );
      }
    }
    const reference =
      typeof item.transactionNumber === "string" ? item.transactionNumber.trim() : "";
    if (!reference) {
      throw new ApiException(
        400,
        "daily_expense_item",
        `${label} is marked paid but has no transaction number.`,
      );
    }
  }
}

function dailyDescriptionWordCount(description: string): number {
  const trimmed = description.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

const DAILY_EXPENSE_DESCRIPTION_MAX_WORDS = 30;

function withDailyExpenseTotals(data: Record<string, unknown>): Record<string, unknown> {
  const items = (dailyItemRows(data) ?? []).map((item) => {
    const withId: Record<string, unknown> = {
      ...item,
      id: typeof item.id === "string" && item.id.trim() ? item.id : randomUUID(),
    };
    return normalizeDailyExpenseParentRow(withId);
  });
  const total = (
    Math.round(items.reduce((sum, item) => sum + (Number(item.lineTotal) || 0), 0) * 100) / 100
  ).toFixed(2);
  return { ...data, items, subtotal: total, total };
}

function preparePublicDailyExpenseData(
  existing: unknown,
  incoming: unknown,
): Record<string, unknown> {
  const previous = asRecord(existing);
  const next = asRecord(incoming);
  const previousItems = dailyItemRows(previous) ?? [];
  const incomingItems = dailyItemRows(next) ?? [];
  const paidRows = previousItems.filter(paidDailyRow);
  const paidIds = new Set(
    paidRows.map((row) => (typeof row.id === "string" ? row.id : "")).filter(Boolean),
  );
  const mergedItems = [
    ...paidRows,
    ...incomingItems.filter((row) => !(typeof row.id === "string" && paidIds.has(row.id))),
  ];
  return withDailyExpenseTotals({
    ...next,
    serial: previous.serial,
    purchaseDate: previous.purchaseDate,
    currency:
      typeof next.currency === "string" && next.currency.trim()
        ? next.currency.trim()
        : previous.currency,
    items: mergedItems,
  });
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
  filters: {
    status?: string;
    scopeType?: string;
    scopeId?: string;
    templateCode?: string;
    purchaseFrom?: string;
    purchaseTo?: string;
    createdFrom?: string;
    createdTo?: string;
    mine?: string;
    q?: string;
  } = {},
) {
  const where: string[] = ["tenant_id = bomi.current_tenant_id()"];
  const params: unknown[] = [];
  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}`);
  }
  const scopeFilter = await operatingBusinessListSql(client, params, {
    explicitScopeType: filters.scopeType,
    explicitScopeId: filters.scopeId,
    typeColumn: "scope_type",
    idColumn: "scope_id",
  });
  if (scopeFilter) {
    where.push(scopeFilter);
  }
  if (filters.templateCode) {
    params.push(filters.templateCode);
    where.push(`template_code = $${params.length}`);
  }
  if (filters.purchaseFrom || filters.purchaseTo) {
    where.push(`template_code = 'daily_expense'`);
    if (filters.purchaseFrom) {
      params.push(filters.purchaseFrom);
      where.push(`data->>'purchaseDate' >= $${params.length}`);
    }
    if (filters.purchaseTo) {
      params.push(filters.purchaseTo);
      where.push(`data->>'purchaseDate' <= $${params.length}`);
    }
  }
  if (filters.createdFrom) {
    params.push(filters.createdFrom);
    where.push(`created_at >= $${params.length}::date`);
  }
  if (filters.createdTo) {
    params.push(filters.createdTo);
    where.push(`created_at < ($${params.length}::date + interval '1 day')`);
  }
  if (filters.mine === "1") {
    const actor = await currentActor(client);
    params.push(actor);
    where.push(`created_by = $${params.length}::uuid`);
  }
  if (filters.q) {
    params.push(`%${filters.q}%`);
    where.push(`data->>'serial' ILIKE $${params.length}`);
  }
  const r = await client.query<FormRow>(
    `SELECT * FROM form_instances WHERE ${where.join(" AND ")} ORDER BY created_at DESC, id LIMIT 200`,
    params,
  );
  return attachCreatorProfiles(client, r.rows);
}

export async function getForm(client: SessionQueryClient, id: string): Promise<FormRow> {
  const r = await client.query<FormRow>("SELECT * FROM form_instances WHERE id = $1::uuid", [id]);
  const row = r.rows[0];
  if (!row) throw new ApiException(404, "form_not_found", "Form was not found.");
  const [enriched] = await attachCreatorProfiles(client, [row]);
  return enriched ?? row;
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
    const data = template.code === "daily_expense" ? dailyExpenseDraftData(input.data) : input.data;
    if (template.code === "daily_expense") {
      const existing = await findDailyExpenseForDate(client, String(data.purchaseDate ?? ""));
      if (existing) {
        throw new ApiException(
          409,
          "daily_expense_exists",
          dailyExpenseExistsMessage(existing.status),
        );
      }
    }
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
        JSON.stringify(data),
        input.totals?.subtotal ?? null,
        input.totals?.tax ?? null,
        input.totals?.total ?? null,
        input.totals?.currency ?? null,
      ],
    );
    const created = r.rows[0];
    if (!created) throw new ApiException(400, "form_validation", "The form could not be created.");
    const [enriched] = await attachCreatorProfiles(client, [created]);
    return enriched ?? created;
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
  const actor = await currentActor(client);
  const form = await getForm(client, id);
  if (form.created_by !== actor) {
    throw new ApiException(
      403,
      "form_creator_only",
      "Only the person who created this draft can edit it.",
    );
  }
  if (!["draft", "clarification_required"].includes(form.status)) {
    throw new ApiException(
      409,
      "form_locked",
      "This form is no longer a draft and cannot be changed.",
    );
  }
  let draftData = input.data;
  if (form.template_code === "daily_expense") {
    const previous =
      typeof form.data === "object" && form.data !== null
        ? (form.data as Record<string, unknown>)
        : {};
    const incoming =
      typeof input.data === "object" && input.data !== null
        ? (input.data as Record<string, unknown>)
        : {};
    const merged = mergeDailyExpenseDraftData(previous, incoming);
    const previousDate =
      typeof previous.purchaseDate === "string" ? previous.purchaseDate.trim() : "";
    const nextDate =
      typeof merged.purchaseDate === "string" ? merged.purchaseDate.trim() : "";
    if (previousDate && nextDate && previousDate !== nextDate) {
      const existing = await findDailyExpenseForDate(client, nextDate);
      if (existing && existing.id !== id) {
        throw new ApiException(
          409,
          "daily_expense_exists",
          dailyExpenseExistsMessage(existing.status),
        );
      }
    }
    draftData = normalizeDailyExpenseItems(merged);
    assertDailyExpensePaidRowsComplete(merged);
  }
  try {
    const sets = ["data = $3::jsonb"];
    const params: unknown[] = [id, input.expectedRevision, JSON.stringify(draftData)];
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
        WHERE id = $1::uuid AND revision = $2
          AND created_by = bomi.current_user_account_id()
          AND status IN ('draft','clarification_required')
        RETURNING *`,
      params,
    );
    if (!r.rows[0])
      throw new ApiException(
        409,
        "form_conflict",
        "This form was saved again since your last sync (often auto-save). Reload or submit again; there is no field-level clash.",
      );
    const [enriched] = await attachCreatorProfiles(client, [r.rows[0]]);
    return enriched ?? r.rows[0];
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
  if (form.created_by !== actor) {
    throw new ApiException(
      403,
      "form_creator_only",
      "Only the person who created this draft can submit it.",
    );
  }
  await requirePermission(client, {
    table: "workflow_permission_grants",
    permissionCode: "workflow.submit",
    scopeType: form.scope_type as
      "tenant" | "legal_entity" | "business" | "brand" | "branch" | "location",
    scopeId: form.scope_id,
  });
  if (form.template_code === "daily_expense") {
    assertDailyExpenseSubmittable(form);
  }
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
      throw new ApiException(
        409,
        "form_conflict",
        "This form was saved again since your last sync (often auto-save). Reload or submit again; there is no field-level clash.",
      );
    const [enriched] = await attachCreatorProfiles(client, [r.rows[0]]);
    return enriched ?? r.rows[0];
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
      ? formRequiresCanonicalPosting(form.template_code)
        ? "approved_pending_posting"
        : "approved"
      : input.decision === "reject"
        ? "rejected"
        : "clarification_required";
  const countsAsApproved = status === "approved" || status === "approved_pending_posting";
  try {
    const r = await client.query<FormRow>(
      `UPDATE form_instances
          SET status=$3, reviewed_by=$4::uuid, reviewed_at=now(), review_reason=$5,
              approved_by = CASE WHEN $6 THEN $4::uuid ELSE approved_by END,
              approved_at = CASE WHEN $6 THEN now() ELSE approved_at END
        WHERE id=$1::uuid AND revision=$2 AND status IN ('submitted','under_review')
        RETURNING *`,
      [id, input.expectedRevision, status, actor, input.reason ?? null, countsAsApproved],
    );
    if (!r.rows[0])
      throw new ApiException(409, "form_conflict", "Form revision conflict; reload and retry.");
    let latest = r.rows[0];
    if (latest.status === "approved_pending_posting") {
      try {
        latest = await postCanonicalForm(client, latest);
      } catch {
        latest = (await getForm(client, id)) as FormRow;
      }
    }
    const [enriched] = await attachCreatorProfiles(client, [latest]);
    return enriched ?? latest;
  } catch (error) {
    if (error instanceof ApiException) throw error;
    rethrowForm(error);
  }
}

export async function retryCanonicalPosting(
  client: SessionQueryClient,
  id: string,
): Promise<FormRow> {
  const form = await getForm(client, id);
  if (form.status === "posted") {
    const [enriched] = await attachCreatorProfiles(client, [form]);
    return enriched ?? form;
  }
  if (!["approved_pending_posting", "posting_failed", "posting_in_progress"].includes(form.status)) {
    throw new ApiException(409, "form_posting_state", "This form is not awaiting canonical posting.");
  }
  const updated = await postCanonicalForm(client, form);
  const [enriched] = await attachCreatorProfiles(client, [updated]);
  return enriched ?? updated;
}

export async function getFormDocumentLinks(client: SessionQueryClient, id: string) {
  await getForm(client, id);
  const links = await listDocumentLinksForForm(client, id);
  const enriched: Array<
    (typeof links)[number] & { display_label?: string; source_form_id?: string | null }
  > = [];
  for (const link of links) {
    const row: (typeof links)[number] & { display_label?: string; source_form_id?: string | null } =
      { ...link };
    if (link.entity_type === "procurement_purchase_order") {
      const po = await client.query<{
        document_number: string;
        supplier_name: string;
        source_form_instance_id: string | null;
      }>(
        `SELECT po.document_number, s.name AS supplier_name, po.source_form_instance_id
           FROM procurement_purchase_orders po
           INNER JOIN procurement_suppliers s
             ON s.tenant_id = po.tenant_id AND s.id = po.supplier_id
          WHERE po.tenant_id = bomi.current_tenant_id() AND po.id = $1::uuid`,
        [link.entity_id],
      );
      const header = po.rows[0];
      if (header) {
        const number = header.document_number?.trim() || "Purchase order";
        row.display_label = `${number} · ${header.supplier_name}`;
        row.source_form_id = header.source_form_instance_id;
      }
    } else if (link.entity_type === "procurement_order") {
      const order = await client.query<{ supplier_name: string; item_name: string }>(
        `SELECT s.name AS supplier_name, i.name AS item_name
           FROM procurement_orders o
           INNER JOIN procurement_suppliers s ON s.tenant_id = o.tenant_id AND s.id = o.supplier_id
           INNER JOIN inventory_items i ON i.tenant_id = o.tenant_id AND i.id = o.item_id
          WHERE o.tenant_id = bomi.current_tenant_id() AND o.id = $1::uuid`,
        [link.entity_id],
      );
      const line = order.rows[0];
      if (line) row.display_label = `${line.supplier_name} · ${line.item_name}`;
    } else if (link.entity_type === "procurement_receipt") {
      row.display_label = "Goods receipt";
    } else if (link.entity_type === "finance_invoice") {
      row.display_label = "Finance invoice";
    }
    enriched.push(row);
  }
  return enriched;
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
    const [enriched] = await attachCreatorProfiles(client, [r.rows[0]]);
    return enriched ?? r.rows[0];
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
  const actor = await currentActor(client);
  const form = await getForm(client, id);
  if (form.created_by !== actor) {
    throw new ApiException(403, "form_creator_only", "Only the form creator can share it.");
  }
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

function mapExpenseVendorRow(row: {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  account_number: string | null;
  bank: string | null;
  linked_procurement_supplier_id?: string | null;
  promoted_procurement_scope_type?: string | null;
  promoted_procurement_scope_id?: string | null;
  linked_supplier_name?: string | null;
}) {
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    phone: row.phone,
    accountNumber: row.account_number,
    bank: row.bank,
    linkedProcurementSupplierId: row.linked_procurement_supplier_id ?? null,
    promotedProcurementScopeType: row.promoted_procurement_scope_type ?? null,
    promotedProcurementScopeId: row.promoted_procurement_scope_id ?? null,
    linkedSupplierName: row.linked_supplier_name ?? null,
  };
}

export async function listExpenseVendors(client: SessionQueryClient) {
  const result = await client.query<{
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    account_number: string | null;
    bank: string | null;
    linked_procurement_supplier_id: string | null;
    promoted_procurement_scope_type: string | null;
    promoted_procurement_scope_id: string | null;
    linked_supplier_name: string | null;
  }>(
    `SELECT vendor.id, vendor.name, vendor.address, vendor.phone, vendor.account_number, vendor.bank,
            vendor.linked_procurement_supplier_id,
            vendor.promoted_procurement_scope_type,
            vendor.promoted_procurement_scope_id,
            supplier.name AS linked_supplier_name
       FROM expense_vendors AS vendor
       LEFT JOIN procurement_suppliers AS supplier
         ON supplier.tenant_id = vendor.tenant_id
        AND supplier.id = vendor.linked_procurement_supplier_id
      WHERE vendor.tenant_id = bomi.current_tenant_id()
        AND vendor.status = 'active'
      ORDER BY vendor.name, vendor.id`,
  );
  return result.rows.map((row) => mapExpenseVendorRow(row));
}

export async function saveExpenseVendor(
  client: SessionQueryClient,
  input: ExpenseVendorCreateInput,
) {
  await currentActor(client);
  const result = await client.query<{
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    account_number: string | null;
    bank: string | null;
    linked_procurement_supplier_id: string | null;
    promoted_procurement_scope_type: string | null;
    promoted_procurement_scope_id: string | null;
  }>(
    `INSERT INTO expense_vendors (tenant_id, name, address, phone, account_number, bank, status)
     VALUES (
       bomi.current_tenant_id(),
       $1,
       NULLIF($2, ''),
       NULLIF($3, ''),
       NULLIF($4, ''),
       NULLIF($5, ''),
       'active'
     )
     ON CONFLICT (tenant_id, name_key) DO UPDATE
       SET address = COALESCE(EXCLUDED.address, expense_vendors.address),
           phone = COALESCE(EXCLUDED.phone, expense_vendors.phone),
           account_number = COALESCE(EXCLUDED.account_number, expense_vendors.account_number),
           bank = COALESCE(EXCLUDED.bank, expense_vendors.bank),
           status = 'active',
           updated_at = now()
     RETURNING id, name, address, phone, account_number, bank,
               linked_procurement_supplier_id,
               promoted_procurement_scope_type,
               promoted_procurement_scope_id`,
    [input.name, input.address, input.phone, input.accountNumber ?? "", input.bank ?? ""],
  );
  const row = result.rows[0];
  return mapExpenseVendorRow({ ...row, linked_supplier_name: null });
}

export async function findDailyExpenseForDate(client: SessionQueryClient, purchaseDate: string) {
  if (!purchaseDate) return null;
  const result = await client.query<{
    id: string;
    status: string;
    revision: number;
  }>(
    `SELECT id, status, revision
       FROM form_instances
      WHERE tenant_id = bomi.current_tenant_id()
        AND template_code = 'daily_expense'
        AND created_by = bomi.current_user_account_id()
        AND data ->> 'purchaseDate' = $1
        AND status <> 'void'
      ORDER BY created_at
      LIMIT 1`,
    [purchaseDate],
  );
  return result.rows[0] ?? null;
}

export async function listTeammates(client: SessionQueryClient) {
  if (await functionPresent(client, "bomi.form_share_candidates()")) {
    const result = await client.query<{
      id: string;
      legal_name: string | null;
      supabase_user_id: string | null;
    }>(
      `SELECT user_account_id::text AS id,
              legal_name,
              supabase_user_id::text
         FROM bomi.form_share_candidates()`,
    );
    return result.rows
      .map((row) => ({
        id: row.id,
        label: memberLabel(row.legal_name),
        supabase_user_id: row.supabase_user_id,
      }))
      .sort(
        (left, right) => left.label.localeCompare(right.label) || left.id.localeCompare(right.id),
      );
  }

  const result = await client.query<{ id: string; label: string }>(
    `SELECT membership.user_account_id::text AS id,
            COALESCE(NULLIF(btrim(member.legal_name), ''), 'Team member') AS label
       FROM tenant_memberships AS membership
       JOIN LATERAL (
         SELECT legal_name
           FROM workforce_members AS candidate
          WHERE candidate.tenant_id = membership.tenant_id
            AND candidate.user_account_id = membership.user_account_id
            AND candidate.status = 'active'
          ORDER BY candidate.created_at
          LIMIT 1
       ) AS member ON true
      WHERE membership.tenant_id = bomi.current_tenant_id()
        AND membership.status = 'active'
        AND membership.user_account_id <> bomi.current_user_account_id()
      ORDER BY label, membership.user_account_id`,
  );
  const profiles = await creatorProfileMap(
    client,
    result.rows.map((row) => row.id),
  );
  if (!profiles) return result.rows.map((row) => ({ ...row, supabase_user_id: null }));
  return result.rows
    .map((row) => ({
      id: row.id,
      label: memberLabel(profiles.get(row.id)?.legal_name, row.label),
      supabase_user_id: profiles.get(row.id)?.supabase_user_id ?? null,
    }))
    .sort(
      (left, right) => left.label.localeCompare(right.label) || left.id.localeCompare(right.id),
    );
}

export async function listFormMembers(client: SessionQueryClient, id: string) {
  const actor = await currentActor(client);
  const form = await getForm(client, id);
  if (form.created_by !== actor) {
    throw new ApiException(403, "form_creator_only", "Only the form creator can manage sharing.");
  }
  const result = await client.query<{
    user_account_id: string;
    label: string;
    created_at: string;
  }>(
    `SELECT shared.user_account_id::text AS user_account_id,
            COALESCE(NULLIF(btrim(member.legal_name), ''), 'Team member') AS label,
            shared.created_at
       FROM form_instance_members AS shared
       LEFT JOIN LATERAL (
         SELECT legal_name
           FROM workforce_members AS candidate
          WHERE candidate.tenant_id = shared.tenant_id
            AND candidate.user_account_id = shared.user_account_id
          ORDER BY CASE WHEN candidate.status = 'active' THEN 0 ELSE 1 END,
                   candidate.created_at
          LIMIT 1
       ) AS member ON true
      WHERE shared.tenant_id = bomi.current_tenant_id()
        AND shared.instance_id = $1::uuid
      ORDER BY shared.created_at, shared.user_account_id`,
    [id],
  );
  const profiles = await creatorProfileMap(
    client,
    result.rows.map((row) => row.user_account_id),
  );
  if (!profiles) {
    return result.rows.map((row) => ({ ...row, supabase_user_id: null }));
  }
  return result.rows.map((row) => ({
    ...row,
    label: memberLabel(profiles.get(row.user_account_id)?.legal_name, row.label),
    supabase_user_id: profiles.get(row.user_account_id)?.supabase_user_id ?? null,
  }));
}

export async function shareFormWithMembers(
  client: SessionQueryClient,
  id: string,
  input: FormMemberShareInput,
): Promise<{ added: number; shared: number }> {
  const actor = await currentActor(client);
  const form = await getForm(client, id);
  if (form.created_by !== actor) {
    throw new ApiException(403, "form_creator_only", "Only the form creator can manage sharing.");
  }
  if (form.status === "void") {
    throw new ApiException(400, "form_void", "A void form cannot be shared.");
  }
  let added = 0;
  for (const userId of [...new Set(input.userAccountIds)]) {
    if (userId === actor) {
      throw new ApiException(400, "share_self_refused", "You already own this form.");
    }
    const shareable = await functionPresent(client, "bomi.form_share_candidates()");
    const member = shareable
      ? await client.query<{ ok: boolean }>(
          `SELECT EXISTS (
             SELECT 1
               FROM bomi.form_share_candidates() AS candidate
              WHERE candidate.user_account_id = $1::uuid
           ) AS ok`,
          [userId],
        )
      : await client.query<{ ok: boolean }>(
          `SELECT bomi.account_is_active_member(bomi.current_tenant_id(), $1::uuid) AS ok`,
          [userId],
        );
    if (member.rows[0]?.ok !== true) {
      throw new ApiException(
        400,
        "share_member_not_found",
        "One selected person is not an active team member.",
      );
    }
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO form_instance_members (tenant_id, instance_id, user_account_id, access, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, 'read', bomi.current_user_account_id())
       ON CONFLICT (tenant_id, instance_id, user_account_id) DO NOTHING
       RETURNING id`,
      [id, userId],
    );
    if (inserted.rows[0]) added += 1;
  }
  return { added, shared: input.userAccountIds.length };
}

export async function removeFormMembers(
  client: SessionQueryClient,
  id: string,
  input: FormMemberShareInput,
): Promise<{ removed: number }> {
  const actor = await currentActor(client);
  const form = await getForm(client, id);
  if (form.created_by !== actor) {
    throw new ApiException(403, "form_creator_only", "Only the form creator can manage sharing.");
  }
  const result = await client.query(
    `DELETE FROM form_instance_members
      WHERE tenant_id = bomi.current_tenant_id()
        AND instance_id = $1::uuid
        AND user_account_id = ANY($2::uuid[])`,
    [id, input.userAccountIds],
  );
  return { removed: result.rowCount ?? 0 };
}

export async function publicGetForm(client: SessionQueryClient, token: string) {
  const r = await client.query<{
    template_code: string;
    data: unknown;
    [key: string]: unknown;
  }>(`SELECT * FROM bomi.form_public_get($1)`, [hashPublicToken(token)]);
  const row = r.rows[0];
  if (!row)
    throw new ApiException(403, "form_link_invalid", "This form link is invalid or has expired.");
  const vendors =
    row.template_code === "daily_expense" ? await publicDailyExpenseVendors(client, token) : [];
  return { ...row, vendors };
}

async function publicDailyExpenseVendors(client: SessionQueryClient, token: string) {
  const present = await client.query<{ present: boolean }>(
    `SELECT to_regprocedure('bomi.form_public_vendors(text)') IS NOT NULL AS present`,
  );
  if (!present.rows[0]?.present) return [];
  const vendors = await client.query<{
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    account_number: string | null;
    bank: string | null;
  }>(
    `SELECT id::text, name, address, phone, account_number, bank FROM bomi.form_public_vendors($1)`,
    [hashPublicToken(token)],
  );
  return vendors.rows.map((row) => ({
    id: row.id,
    name: row.name,
    address: row.address,
    phone: row.phone,
    accountNumber: row.account_number,
    bank: row.bank,
  }));
}

export async function publicSubmitForm(
  client: SessionQueryClient,
  token: string,
  input: FormPublicSubmitInput,
): Promise<{ id: string }> {
  const current = await publicGetForm(client, token);
  let data = asRecord(input.data);
  if (current.template_code === "daily_expense") {
    data = preparePublicDailyExpenseData(current.data, data);
    assertDailyExpenseSubmittable({ data } as FormRow);
  }
  try {
    const r = await client.query<{ id: string }>(
      `SELECT bomi.form_public_submit($1, $2::jsonb, $3, $4) AS id`,
      [
        hashPublicToken(token),
        JSON.stringify(data),
        input.submitterName,
        input.submitterPhone ?? null,
      ],
    );
    return { id: r.rows[0]?.id };
  } catch (error) {
    if (error instanceof ApiException) throw error;
    const code = dbCode(error);
    if (code === "42501")
      throw new ApiException(403, "form_link_invalid", "This form link is invalid or has expired.");
    rethrowForm(error);
  }
}

export type FormAttachmentRow = {
  id: string;
  instance_id: string;
  evidence_object_id: string;
  kind: string;
  created_at: string;
  object_key: string | null;
  content_type: string | null;
  byte_size: string | null;
};

export async function listFormAttachments(
  client: SessionQueryClient,
  formId: string,
): Promise<FormAttachmentRow[]> {
  await getForm(client, formId);
  const result = await client.query<FormAttachmentRow>(
    `SELECT attachment.id,
            attachment.instance_id,
            attachment.evidence_object_id,
            attachment.kind,
            attachment.created_at,
            evidence.object_key,
            evidence.content_type,
            evidence.byte_size::text
       FROM form_attachments AS attachment
       JOIN evidence_objects AS evidence
         ON evidence.tenant_id = attachment.tenant_id
        AND evidence.id = attachment.evidence_object_id
      WHERE attachment.tenant_id = bomi.current_tenant_id()
        AND attachment.instance_id = $1::uuid
      ORDER BY attachment.created_at DESC, attachment.id`,
    [formId],
  );
  return result.rows;
}

export async function attachEvidenceToForm(
  client: SessionQueryClient,
  formId: string,
  input: FormEvidenceAttachInput,
): Promise<FormAttachmentRow> {
  const form = await getForm(client, formId);
  if (form.status === "void") {
    throw new ApiException(400, "form_void", "Void forms cannot accept new supporting evidence.");
  }
  const evidence = await client.query<{ id: string }>(
    `SELECT id FROM evidence_objects
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [input.evidenceObjectId],
  );
  if (!evidence.rows[0]) {
    throw new ApiException(404, "evidence_not_found", "Evidence metadata was not found.");
  }
  try {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO form_attachments (tenant_id, instance_id, evidence_object_id, kind, created_by)
       VALUES (
         bomi.current_tenant_id(),
         $1::uuid,
         $2::uuid,
         $3,
         bomi.current_user_account_id()
       )
       RETURNING id`,
      [formId, input.evidenceObjectId, input.kind],
    );
    const attachmentId = inserted.rows[0]?.id;
    if (!attachmentId) throw new ApiException(400, "form_validation", "Evidence could not be linked.");
    const enriched = await listFormAttachments(client, formId);
    const match = enriched.find((item) => item.id === attachmentId);
    if (!match) throw new ApiException(400, "form_validation", "Evidence could not be linked.");
    return match;
  } catch (error) {
    if (error instanceof ApiException) throw error;
    const code = dbCode(error);
    if (code === "23505") {
      throw new ApiException(
        409,
        "form_evidence_duplicate",
        "This evidence file is already attached to the form.",
      );
    }
    rethrowForm(error);
  }
}

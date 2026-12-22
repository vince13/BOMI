import { createHash, randomBytes } from "node:crypto";
import type {
  CommerceOperatorEnquiryQuery,
  CommercePublicEnquiryInput,
} from "@bomi/validation";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { requirePermission } from "../../organisation/application/require-permission";

function enquiryIngressEnabled(): boolean {
  return process.env.BOMI_STOREFRONT_ENQUIRY_INGRESS === "1";
}

function expectedPrivacyNoticeVersion(): string {
  return (
    process.env.BOMI_STOREFRONT_ENQUIRY_PRIVACY_NOTICE_VERSION?.trim() ||
    "website-privacy-published"
  );
}

function publicReference(): string {
  return `ENQ-${randomBytes(6).toString("hex").toUpperCase()}`;
}

function requestFingerprint(input: CommercePublicEnquiryInput): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function normalizeEmail(email: string): string | null {
  const trimmed = email.trim();
  return trimmed ? trimmed.toLowerCase() : null;
}

async function storefrontBusiness(
  client: SessionQueryClient,
): Promise<{ tenantId: string; storefrontId: string; businessId: string }> {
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

function assertFutureOrTodayEventDate(eventDate: string): void {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (eventDate < today) {
    throw new ApiException(400, "validation_failed", "Choose an event date today or later.");
  }
}

export async function submitPublicEnquiry(
  client: SessionQueryClient,
  input: CommercePublicEnquiryInput,
  idempotencyKey: string,
) {
  if (!enquiryIngressEnabled()) {
    throw new ApiException(
      503,
      "enquiry_ingress_disabled",
      "Enquiry intake is not enabled on the server.",
    );
  }
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    throw new ApiException(400, "idempotency_key_required", "A valid idempotency key is required.");
  }
  if (input.privacyNoticeVersion !== expectedPrivacyNoticeVersion()) {
    throw new ApiException(
      400,
      "privacy_notice_mismatch",
      "Please review the current privacy notice and try again.",
    );
  }
  if (input.eventDate) assertFutureOrTodayEventDate(input.eventDate);

  const storefront = await storefrontBusiness(client);
  const fingerprint = requestFingerprint(input);

  const existingKey = await client.query<{
    public_reference: string;
    request_fingerprint: string | null;
  }>(
    `SELECT public_reference, request_fingerprint
       FROM storefront_customer_enquiries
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
    return { reference: existingKey.rows[0].public_reference, replayed: true };
  }

  const reference = publicReference();
  const email = input.email?.trim() ?? "";
  const inserted = await client.query<{ public_reference: string }>(
    `INSERT INTO storefront_customer_enquiries (
       tenant_id, business_id, storefront_id, public_reference, enquiry_type,
       full_name, phone, email, email_normalized, product_slug, options_text,
       event_date, servings, occasion, budget, message,
       consent_recorded, privacy_notice_version,
       idempotency_key, request_fingerprint, scope_type, scope_id
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4,
       $5, $6, $7, $8, $9, $10,
       NULLIF($11::text, '')::date, $12, $13, $14, $15,
       true, $16,
       $17, $18, 'business', $1::uuid
     )
     RETURNING public_reference`,
    [
      storefront.businessId,
      storefront.storefrontId,
      reference,
      input.type,
      input.fullName,
      input.phone,
      email || null,
      normalizeEmail(email),
      input.productSlug?.trim() || null,
      input.optionsText?.trim() || null,
      input.eventDate?.trim() || null,
      input.servings ?? null,
      input.occasion?.trim() || null,
      input.budget?.trim() || null,
      input.message,
      input.privacyNoticeVersion,
      idempotencyKey,
      fingerprint,
    ],
  );
  const row = inserted.rows[0];
  if (!row) {
    throw new ApiException(503, "enquiry_not_recorded", "The enquiry could not be recorded.");
  }
  return { reference: row.public_reference, replayed: false };
}

export async function listStorefrontEnquiries(
  client: SessionQueryClient,
  query: CommerceOperatorEnquiryQuery,
) {
  const businessId = await client.query<{ business_id: string }>(
    `SELECT business_id::text FROM commerce_storefronts
      WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid
      LIMIT 1`,
    [query.storefrontId],
  );
  const business = businessId.rows[0]?.business_id;
  if (!business) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requirePermission(client, {
    table: "commerce_permission_grants",
    permissionCode: "commerce.order.read",
    scopeType: "business",
    scopeId: business,
  });
  const limit = query.limit ?? 50;
  const result = await client.query<{
    id: string;
    public_reference: string;
    stage: string;
    enquiry_type: string;
    full_name: string;
    phone: string;
    email: string | null;
    submitted_at: string;
    message: string;
  }>(
    `SELECT id::text, public_reference, stage, enquiry_type, full_name, phone, email,
            submitted_at::text, left(message, 240) AS message
       FROM storefront_customer_enquiries
      WHERE tenant_id = bomi.current_tenant_id()
        AND storefront_id = $1::uuid
      ORDER BY submitted_at DESC
      LIMIT $2`,
    [query.storefrontId, limit],
  );
  return {
    enquiries: result.rows.map((row) => ({
      id: row.id,
      reference: row.public_reference,
      stage: row.stage,
      type: row.enquiry_type,
      fullName: row.full_name,
      phone: row.phone,
      email: row.email,
      submittedAt: row.submitted_at,
      messagePreview: row.message,
    })),
  };
}
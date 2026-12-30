import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type { CommerceConsentInput, CommercePolicyVersionCreateInput } from "@bomi/validation";
import type { CommercePublicPolicy } from "@bomi/contracts";
import { loadPublishedStorefront } from "./catalogue";
import {
  commerceDatabaseError,
  currentActorId,
  isoRequired,
  recordAudit,
  requireCommercePermission,
} from "./commerce-common";

export async function createPolicyVersion(
  client: SessionQueryClient,
  input: CommercePolicyVersionCreateInput,
) {
  await requireCommercePermission(client, "commerce.storefront.write", input.businessId ?? null);
  const actor = await currentActorId(client);
  try {
    if (input.status === "active") {
      await client.query(
        `UPDATE commerce_policy_versions
            SET status = 'retired'
          WHERE tenant_id = bomi.current_tenant_id()
            AND business_id IS NOT DISTINCT FROM $1::uuid
            AND policy_type = $2
            AND status = 'active'`,
        [input.businessId ?? null, input.policyType],
      );
    }
    const existing = await client.query<{ id: string }>(
      `SELECT id
         FROM commerce_policy_versions
        WHERE tenant_id = bomi.current_tenant_id()
          AND business_id IS NOT DISTINCT FROM $1::uuid
          AND policy_type = $2
          AND version = $3
        LIMIT 1`,
      [input.businessId ?? null, input.policyType, input.version],
    );
    const result =
      existing.rows[0]?.id != null
        ? await client.query<{ id: string }>(
            `UPDATE commerce_policy_versions
                SET effective_at = $1::timestamptz,
                    status = $2,
                    content_hash = $3,
                    document_url = $4
              WHERE tenant_id = bomi.current_tenant_id()
                AND id = $5::uuid
           RETURNING id, business_id, policy_type, version, effective_at, status, content_hash, document_url, created_at`,
            [
              input.effectiveAt,
              input.status,
              input.contentHash,
              input.documentUrl,
              existing.rows[0].id,
            ],
          )
        : await client.query<{ id: string }>(
            `INSERT INTO commerce_policy_versions
               (tenant_id, business_id, policy_type, version, effective_at, status, content_hash, document_url, created_by)
             VALUES
               (bomi.current_tenant_id(), $1::uuid, $2, $3, $4::timestamptz, $5, $6, $7, $8::uuid)
           RETURNING id, business_id, policy_type, version, effective_at, status, content_hash, document_url, created_at`,
            [
              input.businessId ?? null,
              input.policyType,
              input.version,
              input.effectiveAt,
              input.status,
              input.contentHash,
              input.documentUrl,
              actor,
            ],
          );
    await recordAudit(client, {
      action: "commerce.policy_version_created",
      objectType: "commerce_policy_version",
      objectId: result.rows[0].id,
      payload: { policyType: input.policyType, version: input.version, status: input.status },
    });
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Policy version request is not valid.");
  }
}

export async function listPolicyVersions(client: SessionQueryClient) {
  const result = await client.query(
    `SELECT id, business_id, policy_type, version, effective_at, status, content_hash, document_url, created_at
       FROM commerce_policy_versions
      ORDER BY policy_type, effective_at DESC`,
  );
  return result.rows;
}

export async function publicPolicies(client: SessionQueryClient): Promise<CommercePublicPolicy[]> {
  await loadPublishedStorefront(client);
  const result = await client.query<{
    id: string;
    policy_type: string;
    version: string;
    effective_at: unknown;
    content_hash: string;
    document_url: string;
  }>(
    `SELECT DISTINCT ON (policy.policy_type)
            policy.id, policy.policy_type, policy.version, policy.effective_at,
            policy.content_hash, policy.document_url
       FROM commerce_policy_versions AS policy
       JOIN commerce_storefronts AS storefront
         ON storefront.tenant_id = policy.tenant_id
        AND storefront.id = bomi.current_storefront_id()
      WHERE policy.tenant_id = bomi.current_tenant_id()
        AND policy.status = 'active'
        AND policy.effective_at <= now()
        AND (policy.business_id IS NULL OR policy.business_id = storefront.business_id)
      ORDER BY policy.policy_type, policy.effective_at DESC`,
  );
  return result.rows.map((row) => ({
    id: row.id,
    policyType: row.policy_type,
    version: row.version,
    effectiveAt: isoRequired(row.effective_at),
    contentHash: row.content_hash,
    documentUrl: row.document_url,
  }));
}

export interface GuestCustomer {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: string;
}

export async function findOrCreateGuestCustomer(
  client: SessionQueryClient,
  input: {
    storefrontId: string;
    fullName: string;
    email?: string;
    phone?: string;
  },
): Promise<GuestCustomer> {
  const email = input.email?.trim().toLowerCase() || null;
  const phone = input.phone?.trim() || null;
  if (!email && !phone) {
    throw new ApiException(400, "validation_failed", "A customer email or phone is required.");
  }
  const result = await client.query<{
    id: string;
    full_name: string;
    email: string | null;
    phone: string | null;
    status: string;
  }>(
    `SELECT id, full_name, email, phone, status
       FROM bomi.storefront_guest_customer($1::uuid, $2, $3, $4)`,
    [input.storefrontId, input.fullName, email, phone],
  );
  const customer = result.rows[0];
  if (!customer) {
    throw new ApiException(409, "customer_conflict", "Customer could not be recorded.");
  }
  if (
    customer.status === "blocked" ||
    customer.status === "disabled" ||
    customer.status === "anonymised"
  ) {
    throw new ApiException(403, "customer_blocked", "This customer cannot place an order.");
  }
  return {
    id: customer.id,
    fullName: customer.full_name,
    email: customer.email,
    phone: customer.phone,
    status: customer.status,
  };
}

export async function recordConsents(
  client: SessionQueryClient,
  input: {
    customerId: string;
    storefrontId: string;
    businessId: string;
    consents: readonly CommerceConsentInput[];
    evidence: Record<string, unknown>;
  },
): Promise<void> {
  for (const consent of input.consents) {
    const policy = await client.query<{
      policy_type: string;
      business_id: string | null;
      status: string;
      effective_at: unknown;
    }>(
      `SELECT policy_type, business_id, status, effective_at
         FROM commerce_policy_versions
        WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
      [consent.policyVersionId],
    );
    const version = policy.rows[0];
    if (
      !version ||
      version.status !== "active" ||
      version.policy_type !== consent.consentType ||
      (version.business_id !== null && version.business_id !== input.businessId) ||
      new Date(String(version.effective_at)).getTime() > Date.now()
    ) {
      throw new ApiException(
        400,
        "consent_policy_invalid",
        "A consent references a policy version that is not active for this storefront.",
      );
    }
    try {
      await client.query(
        `INSERT INTO commerce_consents
           (tenant_id, customer_id, storefront_id, policy_version_id, consent_type, granted, evidence)
         VALUES
           (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, $5, $6::jsonb)`,
        [
          input.customerId,
          input.storefrontId,
          consent.policyVersionId,
          consent.consentType,
          consent.granted,
          JSON.stringify({
            ...input.evidence,
            policyVersionId: consent.policyVersionId,
            consentType: consent.consentType,
            recordedAt: new Date().toISOString(),
          }),
        ],
      );
    } catch (error) {
      commerceDatabaseError(error, "Consent request is not valid.");
    }
  }
}

export async function requirePrivacyConsent(
  client: SessionQueryClient,
  input: {
    businessId: string;
    consents: readonly CommerceConsentInput[];
  },
): Promise<void> {
  const active = await client.query<{ id: string }>(
    `SELECT id FROM commerce_policy_versions
      WHERE tenant_id = bomi.current_tenant_id()
        AND policy_type = 'privacy'
        AND status = 'active'
        AND effective_at <= now()
        AND (business_id IS NULL OR business_id = $1::uuid)
      ORDER BY effective_at DESC
      LIMIT 1`,
    [input.businessId],
  );
  if (!active.rows[0]) {
    throw new ApiException(
      409,
      "privacy_policy_not_configured",
      "A privacy policy version is required before an order can be accepted.",
    );
  }
  const granted = input.consents.some(
    (consent) => consent.consentType === "privacy" && consent.granted === true,
  );
  if (!granted) {
    throw new ApiException(
      400,
      "privacy_consent_required",
      "Privacy consent is required before an order can be accepted.",
    );
  }
}

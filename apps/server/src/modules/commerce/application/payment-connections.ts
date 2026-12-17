import type {
  CommercePaymentConnectionCreateInput,
  CommercePaymentConnectionMockActivateInput,
  CommercePaymentConnectionRevokeInput,
} from "@bomi/validation";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  currentPaymentCredentialKeyVersion,
  encryptPaymentSecret,
  generatePaymentWebhookSecret,
  hashPaymentSecretFingerprint,
} from "../../../infrastructure/payments/payment-credential-crypto";
import { isoRequired, requireCommercePermission } from "./commerce-common";
import { mapPaymentDatabaseError, paymentDenied, paymentErrorCodes } from "./payment-errors";
import type { CommercePaymentProviderKey } from "@bomi/contracts";
import { resolveProviderCredentialStatus } from "./payment-credentials";

type ConnectionRow = {
  id: string;
  business_id: string;
  provider: string;
  display_name: string;
  environment: string;
  status: string;
  merchant_id: string | null;
  verified_at: unknown;
  created_at: unknown;
  updated_at: unknown;
};

function mapConnection(row: ConnectionRow) {
  const envStatus = resolveProviderCredentialStatus(row.provider as CommercePaymentProviderKey);
  return {
    id: row.id,
    businessId: row.business_id,
    provider: row.provider,
    displayName: row.display_name,
    environment: row.environment,
    status: row.status,
    merchantId: row.merchant_id,
    verifiedAt: row.verified_at ? isoRequired(row.verified_at) : null,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
    credentialReadiness: {
      outboundReady: row.status === "active" && row.provider === "mock",
      webhookReady: row.status === "active",
      platformEnvFallback: envStatus.webhookReady && row.status !== "active",
    },
  };
}

export async function listBusinessPaymentConnections(
  client: SessionQueryClient,
  businessId: string,
) {
  await requireCommercePermission(client, "commerce.payment.read", businessId);
  const rows = await client.query<ConnectionRow>(
    `SELECT id, business_id, provider, display_name, environment, status,
            merchant_id, verified_at, created_at, updated_at
       FROM commerce_business_payment_connection
      WHERE business_id = $1::uuid AND tenant_id = bomi.current_tenant_id()
      ORDER BY created_at DESC`,
    [businessId],
  );
  return {
    businessId,
    connections: rows.rows.map((row) => mapConnection(row)),
  };
}

export async function createBusinessPaymentConnection(
  client: SessionQueryClient,
  businessId: string,
  body: CommercePaymentConnectionCreateInput,
) {
  await requireCommercePermission(client, "commerce.payment.connect", businessId);
  try {
    const created = await client.query<{ id: string }>(
      `SELECT bomi.commerce_create_payment_connection(
         $1::uuid, $2::text, $3::text, $4::text
       ) AS id`,
      [businessId, body.provider, body.displayName, body.environment ?? "test"],
    );
    const id = created.rows[0]?.id;
    if (!id) {
      throw new ApiException(503, "payment_connection_create_failed", "Connection was not created.");
    }
    const row = await client.query<ConnectionRow>(
      `SELECT id, business_id, provider, display_name, environment, status,
              merchant_id, verified_at, created_at, updated_at
         FROM commerce_business_payment_connection
        WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
      [id],
    );
    if (!row.rows[0]) {
      throw paymentDenied(paymentErrorCodes.intent_not_found, "Connection was not found.");
    }
    return mapConnection(row.rows[0]);
  } catch (error) {
    if (error instanceof ApiException) throw error;
    throw mapPaymentDatabaseError(error);
  }
}

export async function activateMockPaymentConnection(
  client: SessionQueryClient,
  businessId: string,
  body: CommercePaymentConnectionMockActivateInput,
) {
  await requireCommercePermission(client, "commerce.payment.connect", businessId);
  const connection = await client.query<{ id: string; provider: string; business_id: string }>(
    `SELECT id, provider, business_id
       FROM commerce_business_payment_connection
      WHERE id = $1::uuid AND business_id = $2::uuid AND tenant_id = bomi.current_tenant_id()`,
    [body.connectionId, businessId],
  );
  if (!connection.rows[0]) {
    throw new ApiException(404, "not_found", "Connection was not found.");
  }
  if (connection.rows[0].provider !== "mock") {
    throw new ApiException(409, "provider_not_mock", "Mock activation is only valid for mock provider.");
  }
  const secret = body.webhookSecret?.trim() || generatePaymentWebhookSecret();
  const encrypted = encryptPaymentSecret(secret);
  const keyVersion = currentPaymentCredentialKeyVersion();
  await client.query(
    `SELECT bomi.commerce_store_payment_connection_secret(
       $1::uuid, 'webhook_secret', $2::integer, $3::jsonb
     )`,
    [body.connectionId, keyVersion, JSON.stringify(encrypted)],
  );
  if (body.storefrontId && body.linkEnablement !== false) {
    await client.query(
      `SELECT bomi.commerce_link_storefront_payment_connection($1::uuid, 'mock', $2::uuid)`,
      [body.storefrontId, body.connectionId],
    );
  }
  return {
    connectionId: body.connectionId,
    webhookSecretFingerprint: hashPaymentSecretFingerprint(secret),
    webhookSecretIssuedOnce: !body.webhookSecret,
  };
}

export async function revokeBusinessPaymentConnection(
  client: SessionQueryClient,
  businessId: string,
  body: CommercePaymentConnectionRevokeInput,
) {
  await requireCommercePermission(client, "commerce.payment.connect", businessId);
  try {
    await client.query(`SELECT bomi.commerce_revoke_payment_connection($1::uuid, $2::text)`, [
      body.connectionId,
      body.reason ?? null,
    ]);
  } catch (error) {
    throw mapPaymentDatabaseError(error);
  }
  return { connectionId: body.connectionId, status: "revoked" as const };
}
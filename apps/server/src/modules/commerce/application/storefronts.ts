import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  encryptSigningSecret,
  generateCredentialKeyPrefix,
  generateSigningSecret,
  hashSecret,
  signatureUsage,
  StorefrontCredentialKeyNotConfiguredError,
  StorefrontCredentialKeyVersionError,
} from "../../../infrastructure/storefront/credential-crypto";
import type {
  StorefrontCapabilityInput,
  StorefrontCreateInput,
  StorefrontCredentialCreateInput,
  StorefrontDomainInput,
  StorefrontUpdateInput,
} from "@bomi/validation";
import type {
  StorefrontCapability,
  StorefrontCredentialIssued,
  StorefrontCredentialSummary,
  StorefrontDomain,
  StorefrontSummary,
} from "@bomi/contracts";
import {
  commerceDatabaseError,
  currentActorId,
  iso,
  isoRequired,
  objectOrEmpty,
  recordAudit,
  requireCommercePermission,
} from "./commerce-common";
import {
  assertCommerceBusinessMatchesOperating,
  operatingBusinessIdColumnFilterSql,
} from "./commerce-operating-context";

interface StorefrontRow {
  [key: string]: unknown;
  id: string;
  tenant_id: string;
  business_id: string;
  business_name: string;
  legal_entity_name: string;
  branch_id: string | null;
  name: string;
  slug: string;
  status: string;
  publication_state: string;
  default_currency: string;
  time_zone: string;
  public_config: unknown;
  created_at: unknown;
  updated_at: unknown;
}

const STOREFRONT_SELECT = `
  SELECT storefront.id, storefront.tenant_id, storefront.business_id,
         business.name AS business_name, legal_entity.name AS legal_entity_name,
         storefront.branch_id, storefront.name, storefront.slug, storefront.status,
         storefront.publication_state, storefront.default_currency, storefront.time_zone,
         storefront.public_config, storefront.created_at, storefront.updated_at
  FROM commerce_storefronts AS storefront
  JOIN businesses AS business
    ON business.id = storefront.business_id
   AND business.tenant_id = storefront.tenant_id
  JOIN legal_entities AS legal_entity
    ON legal_entity.id = business.legal_entity_id
   AND legal_entity.tenant_id = business.tenant_id
`;

export async function listStorefronts(client: SessionQueryClient): Promise<StorefrontSummary[]> {
  const params: unknown[] = [];
  const operatingFilter = await operatingBusinessIdColumnFilterSql(
    client,
    params,
    "storefront.business_id",
  );
  const result = await client.query<StorefrontRow>(
    `${STOREFRONT_SELECT} WHERE 1=1${operatingFilter} ORDER BY storefront.name, storefront.id`,
    params,
  );
  return Promise.all(result.rows.map((row) => hydrateStorefront(client, row)));
}

export async function getStorefront(
  client: SessionQueryClient,
  storefrontId: string,
): Promise<StorefrontSummary> {
  const row = await loadStorefrontRow(client, storefrontId);
  if (!row) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  return hydrateStorefront(client, row);
}

export async function createStorefront(
  client: SessionQueryClient,
  input: StorefrontCreateInput,
): Promise<StorefrontSummary> {
  await assertCommerceBusinessMatchesOperating(client, input.businessId);
  await requireCommercePermission(client, "commerce.storefront.write", input.businessId);
  const business = await client.query<{ id: string }>(
    "SELECT id FROM businesses WHERE id = $1::uuid",
    [input.businessId],
  );
  if (!business.rows[0]) {
    throw new ApiException(404, "business_not_found", "Business was not found.");
  }
  if (input.branchId) {
    const branch = await client.query<{ business_id: string }>(
      "SELECT business_id FROM branches WHERE id = $1::uuid",
      [input.branchId],
    );
    if (!branch.rows[0] || branch.rows[0].business_id !== input.businessId) {
      throw new ApiException(400, "validation_failed", "Branch is not in this business.");
    }
  }
  const actor = await currentActorId(client);
  let row: StorefrontRow;
  try {
    const created = await client.query<{ id: string }>(
      `INSERT INTO commerce_storefronts
         (tenant_id, business_id, branch_id, name, slug, default_currency, time_zone, public_config, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, $6, $7::jsonb, $8::uuid)
       RETURNING id`,
      [
        input.businessId,
        input.branchId ?? null,
        input.name,
        input.slug,
        input.defaultCurrency,
        input.timeZone,
        JSON.stringify(input.publicConfig),
        actor,
      ],
    );
    const storefrontId = created.rows[0]?.id;
    if (!storefrontId) {
      throw new ApiException(409, "storefront_conflict", "Storefront could not be created.");
    }
    await client.query(
      `INSERT INTO commerce_storefront_capabilities (tenant_id, storefront_id, capability, enabled)
       VALUES
         (bomi.current_tenant_id(), $1::uuid, 'catalogue', true),
         (bomi.current_tenant_id(), $1::uuid, 'delivery', true),
         (bomi.current_tenant_id(), $1::uuid, 'collection', false),
         (bomi.current_tenant_id(), $1::uuid, 'guest_checkout', true),
         (bomi.current_tenant_id(), $1::uuid, 'registered_accounts', false),
         (bomi.current_tenant_id(), $1::uuid, 'online_payment', false),
         (bomi.current_tenant_id(), $1::uuid, 'order_tracking', true),
         (bomi.current_tenant_id(), $1::uuid, 'consent', true)`,
      [storefrontId],
    );
    if (input.domain) {
      await client.query(
        `INSERT INTO commerce_storefront_domains (tenant_id, storefront_id, hostname, is_primary)
         VALUES (bomi.current_tenant_id(), $1::uuid, $2, true)`,
        [storefrontId, input.domain],
      );
    }
    await recordAudit(client, {
      action: "commerce.storefront_created",
      objectType: "commerce_storefront",
      objectId: storefrontId,
      payload: { slug: input.slug, businessId: input.businessId },
    });
    const loaded = await loadStorefrontRow(client, storefrontId);
    if (!loaded) {
      throw new ApiException(409, "storefront_conflict", "Storefront could not be created.");
    }
    row = loaded;
  } catch (error) {
    commerceDatabaseError(error, "Storefront request is not valid.");
  }
  return hydrateStorefront(client, row);
}

export async function updateStorefront(
  client: SessionQueryClient,
  storefrontId: string,
  input: StorefrontUpdateInput,
): Promise<StorefrontSummary> {
  const existing = await loadStorefrontRow(client, storefrontId);
  if (!existing) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(client, "commerce.storefront.write", existing.business_id);
  if (input.branchId) {
    const branch = await client.query<{ business_id: string }>(
      "SELECT business_id FROM branches WHERE id = $1::uuid",
      [input.branchId],
    );
    if (!branch.rows[0] || branch.rows[0].business_id !== existing.business_id) {
      throw new ApiException(400, "validation_failed", "Branch is not in this business.");
    }
  }
  const nextStatus = input.status ?? existing.status;
  const nextPublication = input.publicationState ?? existing.publication_state;
  if (nextPublication === "published" && nextStatus !== "active") {
    throw new ApiException(
      409,
      "storefront_not_published",
      "A storefront must be active before it can be published.",
    );
  }
  const fields: string[] = [];
  const params: unknown[] = [];
  const push = (column: string, value: unknown, cast = "") => {
    params.push(value);
    fields.push(`${column} = $${params.length}${cast}`);
  };
  if (input.name !== undefined) push("name", input.name);
  if (input.branchId !== undefined) push("branch_id", input.branchId);
  if (input.status !== undefined) push("status", input.status);
  if (input.publicationState !== undefined) push("publication_state", input.publicationState);
  if (input.defaultCurrency !== undefined) push("default_currency", input.defaultCurrency);
  if (input.timeZone !== undefined) push("time_zone", input.timeZone);
  if (input.publicConfig !== undefined)
    push("public_config", JSON.stringify(input.publicConfig), "::jsonb");
  if (fields.length === 0) {
    return hydrateStorefront(client, existing);
  }
  params.push(storefrontId);
  try {
    await client.query(
      `UPDATE commerce_storefronts
          SET ${fields.join(", ")}, updated_at = now()
        WHERE id = $${params.length}::uuid`,
      params,
    );
  } catch (error) {
    commerceDatabaseError(error, "Storefront request is not valid.");
  }
  await recordAudit(client, {
    action: "commerce.storefront_updated",
    objectType: "commerce_storefront",
    objectId: storefrontId,
    payload: { fields: Object.keys(input) },
  });
  const loaded = await loadStorefrontRow(client, storefrontId);
  if (!loaded) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  return hydrateStorefront(client, loaded);
}

export async function addStorefrontDomain(
  client: SessionQueryClient,
  storefrontId: string,
  input: StorefrontDomainInput,
): Promise<StorefrontDomain> {
  const storefront = await loadStorefrontRow(client, storefrontId);
  if (!storefront) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(client, "commerce.storefront.write", storefront.business_id);
  try {
    if (input.isPrimary) {
      await client.query(
        `UPDATE commerce_storefront_domains
            SET is_primary = false
          WHERE storefront_id = $1::uuid AND is_primary`,
        [storefrontId],
      );
    }
    const result = await client.query<{
      id: string;
      hostname: string;
      is_primary: boolean;
      status: string;
    }>(
      `INSERT INTO commerce_storefront_domains (tenant_id, storefront_id, hostname, is_primary)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3)
       RETURNING id, hostname, is_primary, status`,
      [storefrontId, input.hostname, input.isPrimary],
    );
    const row = result.rows[0];
    await recordAudit(client, {
      action: "commerce.storefront_domain_added",
      objectType: "commerce_storefront_domain",
      objectId: row.id,
      payload: { storefrontId, hostname: input.hostname },
    });
    return { id: row.id, hostname: row.hostname, isPrimary: row.is_primary, status: row.status };
  } catch (error) {
    commerceDatabaseError(error, "The domain is already in use or is not valid.");
  }
}

export async function setStorefrontCapability(
  client: SessionQueryClient,
  storefrontId: string,
  input: StorefrontCapabilityInput,
): Promise<StorefrontCapability> {
  if (
    (input.capability === "registered_accounts" || input.capability === "online_payment") &&
    input.enabled
  ) {
    throw new ApiException(
      409,
      "capability_not_enabled",
      "This capability remains disabled until separately authorised.",
    );
  }
  const storefront = await loadStorefrontRow(client, storefrontId);
  if (!storefront) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(client, "commerce.storefront.write", storefront.business_id);
  try {
    const result = await client.query<{
      capability: string;
      enabled: boolean;
      config: unknown;
    }>(
      `INSERT INTO commerce_storefront_capabilities (tenant_id, storefront_id, capability, enabled, config, updated_at)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4::jsonb, now())
       ON CONFLICT (storefront_id, capability)
       DO UPDATE SET enabled = EXCLUDED.enabled, config = EXCLUDED.config, updated_at = now()
       RETURNING capability, enabled, config`,
      [storefrontId, input.capability, input.enabled, JSON.stringify(input.config)],
    );
    const row = result.rows[0];
    await recordAudit(client, {
      action: "commerce.storefront_capability_updated",
      objectType: "commerce_storefront",
      objectId: storefrontId,
      payload: { capability: input.capability, enabled: input.enabled },
    });
    return {
      capability: row.capability,
      enabled: row.enabled,
      config: objectOrEmpty(row.config),
    };
  } catch (error) {
    commerceDatabaseError(error, "The capability request is not valid.");
  }
}

export async function listStorefrontCredentials(
  client: SessionQueryClient,
  storefrontId: string,
): Promise<StorefrontCredentialSummary[]> {
  const storefront = await loadStorefrontRow(client, storefrontId);
  if (!storefront) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(client, "commerce.storefront.write", storefront.business_id);
  const result = await client.query<{
    id: string;
    name: string;
    key_prefix: string;
    status: string;
    expires_at: unknown;
    last_used_at: unknown;
    revoked_at: unknown;
    created_at: unknown;
  }>(
    `SELECT id, name, key_prefix, status, expires_at, last_used_at, revoked_at, created_at
       FROM commerce_storefront_credentials
      WHERE storefront_id = $1::uuid
      ORDER BY created_at DESC, id`,
    [storefrontId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    keyPrefix: row.key_prefix,
    status: row.status,
    expiresAt: iso(row.expires_at),
    lastUsedAt: iso(row.last_used_at),
    revokedAt: iso(row.revoked_at),
    createdAt: isoRequired(row.created_at),
  }));
}

export async function issueStorefrontCredential(
  client: SessionQueryClient,
  storefrontId: string,
  input: StorefrontCredentialCreateInput,
): Promise<StorefrontCredentialIssued> {
  const storefront = await loadStorefrontRow(client, storefrontId);
  if (!storefront) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(client, "commerce.storefront.write", storefront.business_id);
  const actor = await currentActorId(client);
  const secret = generateSigningSecret();
  const keyPrefix = generateCredentialKeyPrefix();
  let encrypted: ReturnType<typeof encryptSigningSecret>;
  try {
    encrypted = encryptSigningSecret(secret);
  } catch (error) {
    if (
      error instanceof StorefrontCredentialKeyNotConfiguredError ||
      error instanceof StorefrontCredentialKeyVersionError
    ) {
      throw new ApiException(
        503,
        "storefront_auth_not_configured",
        "Storefront credential encryption is not configured.",
      );
    }
    throw error;
  }
  try {
    const result = await client.query<{
      id: string;
      name: string;
      key_prefix: string;
      status: string;
      expires_at: unknown;
      last_used_at: unknown;
      revoked_at: unknown;
      created_at: unknown;
    }>(
      `INSERT INTO commerce_storefront_credentials
         (tenant_id, storefront_id, name, key_prefix, secret_hash,
          signing_ciphertext, signing_iv, signing_tag, key_version, expires_at, created_by)
       VALUES
         (bomi.current_tenant_id(), $1::uuid, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz, $10::uuid)
       RETURNING id, name, key_prefix, status, expires_at, last_used_at, revoked_at, created_at`,
      [
        storefrontId,
        input.name,
        keyPrefix,
        hashSecret(secret),
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.tag,
        encrypted.keyVersion,
        input.expiresAt ?? null,
        actor,
      ],
    );
    const row = result.rows[0];
    await recordAudit(client, {
      action: "commerce.storefront_credential_issued",
      objectType: "commerce_storefront_credential",
      objectId: row.id,
      payload: { storefrontId, keyPrefix, expiresAt: input.expiresAt ?? null },
    });
    return {
      credential: {
        id: row.id,
        name: row.name,
        keyPrefix: row.key_prefix,
        status: row.status,
        expiresAt: iso(row.expires_at),
        lastUsedAt: iso(row.last_used_at),
        revokedAt: iso(row.revoked_at),
        createdAt: isoRequired(row.created_at),
      },
      secret,
      algorithm: "HMAC-SHA256",
      canonicalRequest:
        "METHOD\\npath-with-query\\ntimestamp\\nnonce\\nsha256(canonical-json-body)",
      usage: signatureUsage(),
    };
  } catch (error) {
    commerceDatabaseError(error, "The credential request is not valid.");
  }
}

export async function revokeStorefrontCredential(
  client: SessionQueryClient,
  storefrontId: string,
  credentialId: string,
): Promise<{ revoked: true }> {
  const storefront = await loadStorefrontRow(client, storefrontId);
  if (!storefront) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(client, "commerce.storefront.write", storefront.business_id);
  const actor = await currentActorId(client);
  const result = await client.query<{ id: string }>(
    `UPDATE commerce_storefront_credentials
        SET status = 'revoked', revoked_at = now(), revoked_by = $3::uuid, updated_at = now()
      WHERE id = $1::uuid AND storefront_id = $2::uuid AND status = 'active'
      RETURNING id`,
    [credentialId, storefrontId, actor],
  );
  if (!result.rows[0]) {
    throw new ApiException(404, "credential_not_found", "Active credential was not found.");
  }
  await recordAudit(client, {
    action: "commerce.storefront_credential_revoked",
    objectType: "commerce_storefront_credential",
    objectId: credentialId,
    payload: { storefrontId },
  });
  return { revoked: true };
}

export async function rotateStorefrontCredential(
  client: SessionQueryClient,
  storefrontId: string,
  input: StorefrontCredentialCreateInput,
): Promise<StorefrontCredentialIssued> {
  const storefront = await loadStorefrontRow(client, storefrontId);
  if (!storefront) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(client, "commerce.storefront.write", storefront.business_id);
  const actor = await currentActorId(client);
  await client.query(
    `UPDATE commerce_storefront_credentials
        SET status = 'revoked', revoked_at = now(), revoked_by = $2::uuid, updated_at = now()
      WHERE storefront_id = $1::uuid AND status = 'active'`,
    [storefrontId, actor],
  );
  return issueStorefrontCredential(client, storefrontId, input);
}

async function loadStorefrontRow(
  client: SessionQueryClient,
  storefrontId: string,
): Promise<StorefrontRow | null> {
  const result = await client.query<StorefrontRow>(
    `${STOREFRONT_SELECT} WHERE storefront.id = $1::uuid`,
    [storefrontId],
  );
  const row = result.rows[0] ?? null;
  if (row) {
    await assertCommerceBusinessMatchesOperating(client, row.business_id);
  }
  return row;
}

async function hydrateStorefront(
  client: SessionQueryClient,
  row: StorefrontRow,
): Promise<StorefrontSummary> {
  const [capabilities, domains] = await Promise.all([
    client.query<{ capability: string; enabled: boolean; config: unknown }>(
      `SELECT capability, enabled, config
         FROM commerce_storefront_capabilities
        WHERE storefront_id = $1::uuid
        ORDER BY capability`,
      [row.id],
    ),
    client.query<{ id: string; hostname: string; is_primary: boolean; status: string }>(
      `SELECT id, hostname, is_primary, status
         FROM commerce_storefront_domains
        WHERE storefront_id = $1::uuid
        ORDER BY is_primary DESC, hostname`,
      [row.id],
    ),
  ]);
  return {
    id: row.id,
    tenantId: row.tenant_id,
    businessId: row.business_id,
    businessName: row.business_name,
    legalEntityName: row.legal_entity_name,
    branchId: row.branch_id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    publicationState: row.publication_state,
    defaultCurrency: row.default_currency.trim(),
    timeZone: row.time_zone,
    publicConfig: objectOrEmpty(row.public_config),
    capabilities: capabilities.rows.map((capability) => ({
      capability: capability.capability,
      enabled: capability.enabled,
      config: objectOrEmpty(capability.config),
    })),
    domains: domains.rows.map((domain) => ({
      id: domain.id,
      hostname: domain.hostname,
      isPrimary: domain.is_primary,
      status: domain.status,
    })),
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

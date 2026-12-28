import { randomUUID } from "node:crypto";
import {
  AI_PROVIDER_CATALOGUE,
  aiExecutableModelCreateSchema,
  aiExecutableModelUpdateSchema,
  type AiExecutableModelUpdateInput,
  aiProviderConnectionCreateSchema,
  aiProviderConnectionUpdateSchema,
  normalizeModelAllowlistEntries,
  type AiExecutableModelCreateInput,
  type AiProviderConnectionCreateInput,
  type AiProviderConnectionUpdateInput,
  type AiProviderKey,
  type AiProviderListQuery,
  type AiProviderNetworkSettings,
} from "@bomi/validation";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import {
  AiCredentialDecryptionError,
  AiCredentialKeyNotConfiguredError,
  AiCredentialKeyVersionError,
  decryptAiCredential,
  encryptAiCredential,
} from "../infrastructure/ai-credential-crypto";

export interface SafeAiProviderConnection {
  id: string;
  name: string;
  providerKey: AiProviderKey;
  ownership: "business_owned" | "platform_managed";
  endpointUrl: string;
  modelAllowlist: string[];
  networkSettings: AiProviderNetworkSettings;
  status: "active" | "revoked";
  scopeType: string;
  scopeId: string;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
}

export interface SafeAiExecutableModel {
  id: string;
  connectionId: string;
  connectionName: string;
  providerKey: AiProviderKey;
  ownership: "business_owned" | "platform_managed";
  modelKey: string;
  displayName: string;
  capabilities: string[];
  contextWindowTokens: number;
  maxOutputTokens: number;
  inputCostPerMillionUsd: number;
  outputCostPerMillionUsd: number;
  status: "active" | "archived";
  scopeType: string;
  scopeId: string;
  createdAt: string;
}

export interface AiExecutionTarget {
  modelId: string;
  connectionId: string;
  providerKey: AiProviderKey;
  ownership: "business_owned" | "platform_managed";
  endpointUrl: string;
  modelAllowlist: string[];
  networkSettings: AiProviderNetworkSettings;
  modelKey: string;
  capabilities: string[];
  maxOutputTokens: number;
  inputCostPerMillionUsd: number;
  outputCostPerMillionUsd: number;
  credential: {
    ciphertext: string;
    iv: string;
    tag: string;
    keyVersion: number;
    fingerprint: string;
  };
}

export function aiProviderCatalogue() {
  return AI_PROVIDER_CATALOGUE.map((entry) => ({ ...entry, implemented: true as const }));
}

function mapDatabaseError(error: unknown): never {
  if (error instanceof ApiException) throw error;
  if (error instanceof AiCredentialKeyNotConfiguredError) {
    throw new ApiException(
      503,
      "ai_credential_key_not_configured",
      "AI credential encryption is not configured on the server.",
    );
  }
  if (error instanceof AiCredentialKeyVersionError) {
    throw new ApiException(
      503,
      "ai_credential_key_version_unavailable",
      "The active AI credential encryption key is not available on the server.",
    );
  }
  if (error instanceof AiCredentialDecryptionError) {
    throw new ApiException(
      503,
      "ai_credential_unavailable",
      "The stored AI provider credential could not be used.",
    );
  }
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = String((error as { code?: unknown }).code);
    if (code === "42501") {
      throw new ApiException(403, "permission_denied", "AI provider management is not granted.");
    }
    if (code === "23505") {
      throw new ApiException(409, "ai_record_conflict", "That AI configuration already exists.");
    }
    if (code === "23514" || code === "22P02" || code === "22023") {
      const detail = String((error as { message?: unknown }).message ?? "");
      if (detail.includes("active executable models still use removed allowlist keys")) {
        throw new ApiException(
          400,
          "ai_provider_allowlist_active_models",
          "An active executable model still uses a model key removed from the allowlist.",
        );
      }
      throw new ApiException(400, "ai_configuration_invalid", "The AI configuration is not valid.");
    }
  }
  throw error;
}

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return new Date(String(value)).toISOString();
}

function isoOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : iso(value);
}

export function encryptProviderApiKey(
  apiKey: string,
  context: { tenantId: string; connectionId: string },
) {
  return encryptAiCredential(apiKey, context);
}

export function decryptProviderApiKey(
  credential: {
    ciphertext: string;
    iv: string;
    tag: string;
    keyVersion: number;
  },
  context: { tenantId: string; connectionId: string },
): string {
  return decryptAiCredential(credential, context);
}

/**
 * Creates an executable provider connection and its encrypted credential in one
 * database transaction. Only the connection id is returned; the key never leaves
 * the server, is never logged, and is never selected back by the API.
 */
export async function createProviderConnection(
  client: SessionQueryClient,
  input: AiProviderConnectionCreateInput,
  tenantId: string,
): Promise<{ ok: true; id: string }> {
  const parsed = aiProviderConnectionCreateSchema.parse(input);
  const { apiKey, ...connection } = parsed;
  const connectionId = randomUUID();
  let encrypted;
  try {
    encrypted = encryptAiCredential(apiKey, { tenantId, connectionId });
  } catch (error) {
    mapDatabaseError(error);
  }
  try {
    const result = await client.query<{ connection_id: string }>(
      `SELECT bomi.create_ai_provider_connection(
         $1::uuid, $2, $3, $4, $5, $6::text[], $7::jsonb, $8, $9::uuid,
         $10, $11, $12, $13::int, $14
       ) AS connection_id`,
      [
        connectionId,
        connection.name,
        connection.providerKey,
        connection.ownership,
        connection.endpointUrl,
        connection.modelAllowlist,
        JSON.stringify(connection.network ?? {}),
        connection.scopeType,
        connection.scopeId,
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.tag,
        encrypted.keyVersion,
        encrypted.fingerprint,
      ],
    );
    const id = result.rows[0]?.connection_id;
    if (typeof id !== "string") {
      throw new ApiException(403, "permission_denied", "AI provider management is not granted.");
    }
    return { ok: true, id };
  } catch (error) {
    mapDatabaseError(error);
  }
}

export async function rotateProviderCredential(
  client: SessionQueryClient,
  input: { connectionId: string; apiKey: string },
  tenantId: string,
): Promise<{ ok: true; credentialId: string }> {
  let encrypted;
  try {
    encrypted = encryptAiCredential(input.apiKey, {
      tenantId,
      connectionId: input.connectionId,
    });
  } catch (error) {
    mapDatabaseError(error);
  }
  try {
    const result = await client.query<{ credential_id: string }>(
      `SELECT bomi.rotate_ai_provider_credential($1::uuid, $2, $3, $4, $5::int, $6) AS credential_id`,
      [
        input.connectionId,
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.tag,
        encrypted.keyVersion,
        encrypted.fingerprint,
      ],
    );
    const credentialId = result.rows[0]?.credential_id;
    if (typeof credentialId !== "string") {
      throw new ApiException(403, "permission_denied", "AI provider management is not granted.");
    }
    return { ok: true, credentialId };
  } catch (error) {
    mapDatabaseError(error);
  }
}

export async function revokeProviderConnection(
  client: SessionQueryClient,
  connectionId: string,
): Promise<{ ok: true }> {
  try {
    await client.query(`SELECT bomi.revoke_ai_provider_connection($1::uuid)`, [connectionId]);
    return { ok: true };
  } catch (error) {
    mapDatabaseError(error);
  }
}

export async function updateProviderConnection(
  client: SessionQueryClient,
  connectionId: string,
  input: AiProviderConnectionUpdateInput,
): Promise<{ ok: true; id: string }> {
  const parsed = aiProviderConnectionUpdateSchema.parse(input);
  try {
    const result = await client.query<{ connection_id: string }>(
      `SELECT bomi.update_ai_provider_connection(
         $1::uuid, $2, $3, $4::text[], $5::jsonb
       ) AS connection_id`,
      [
        connectionId,
        parsed.name,
        parsed.endpointUrl,
        parsed.modelAllowlist,
        JSON.stringify(parsed.network ?? {}),
      ],
    );
    const id = result.rows[0]?.connection_id;
    if (typeof id !== "string") {
      throw new ApiException(403, "permission_denied", "AI provider management is not granted.");
    }
    return { ok: true, id };
  } catch (error) {
    mapDatabaseError(error);
  }
}

export async function createExecutableModel(
  client: SessionQueryClient,
  input: AiExecutableModelCreateInput,
): Promise<{ ok: true; id: string }> {
  const parsed = aiExecutableModelCreateSchema.parse(input);
  try {
    const result = await client.query<{ model_id: string }>(
      `SELECT bomi.create_ai_executable_model(
         $1::uuid, $2, $3, $4::text[], $5::int, $6::int, $7::numeric, $8::numeric
       ) AS model_id`,
      [
        parsed.connectionId,
        parsed.modelKey,
        parsed.displayName,
        parsed.capabilities,
        parsed.contextWindowTokens,
        parsed.maxOutputTokens,
        parsed.inputCostPerMillionUsd,
        parsed.outputCostPerMillionUsd,
      ],
    );
    const id = result.rows[0]?.model_id;
    if (typeof id !== "string") {
      throw new ApiException(403, "permission_denied", "AI provider management is not granted.");
    }
    return { ok: true, id };
  } catch (error) {
    mapDatabaseError(error);
  }
}

export async function updateExecutableModel(
  client: SessionQueryClient,
  modelId: string,
  input: AiExecutableModelUpdateInput,
): Promise<{ ok: true; id: string }> {
  const parsed = aiExecutableModelUpdateSchema.parse(input);
  try {
    const result = await client.query<{ model_id: string }>(
      `SELECT bomi.update_ai_executable_model(
         $1::uuid, $2, $3::text[], $4::int, $5::int, $6::numeric, $7::numeric
       ) AS model_id`,
      [
        modelId,
        parsed.displayName,
        parsed.capabilities,
        parsed.contextWindowTokens,
        parsed.maxOutputTokens,
        parsed.inputCostPerMillionUsd,
        parsed.outputCostPerMillionUsd,
      ],
    );
    const id = result.rows[0]?.model_id;
    if (typeof id !== "string") {
      throw new ApiException(403, "permission_denied", "AI provider management is not granted.");
    }
    return { ok: true, id };
  } catch (error) {
    mapDatabaseError(error);
  }
}

export async function archiveExecutableModel(
  client: SessionQueryClient,
  modelId: string,
): Promise<{ ok: true; id: string }> {
  try {
    const result = await client.query<{ model_id: string }>(
      `SELECT bomi.archive_ai_executable_model($1::uuid) AS model_id`,
      [modelId],
    );
    const id = result.rows[0]?.model_id;
    if (typeof id !== "string") {
      throw new ApiException(403, "permission_denied", "AI provider management is not granted.");
    }
    return { ok: true, id };
  } catch (error) {
    mapDatabaseError(error);
  }
}

export async function listProviderConnections(
  client: SessionQueryClient,
  query: AiProviderListQuery,
): Promise<SafeAiProviderConnection[]> {
  const params: unknown[] = [];
  let where = "tenant_id = bomi.current_tenant_id()";
  if (query.scopeType && query.scopeId) {
    params.push(query.scopeType, query.scopeId);
    where += ` AND scope_type = $${params.length - 1} AND scope_id = $${params.length}::uuid`;
  }
  const result = await client.query<Record<string, unknown>>(
    `SELECT id, name, provider_key, ownership, endpoint_url, model_allowlist,
            network_settings, status, scope_type, scope_id, created_at, updated_at, revoked_at
     FROM ai_provider_connections
     WHERE ${where}
     ORDER BY created_at DESC, id
     LIMIT 100`,
    params,
  );
  return result.rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    providerKey: String(row.provider_key) as AiProviderKey,
    ownership: String(row.ownership) as SafeAiProviderConnection["ownership"],
    endpointUrl: String(row.endpoint_url),
    modelAllowlist: normalizeModelAllowlistEntries(
      Array.isArray(row.model_allowlist) ? row.model_allowlist.map((entry) => String(entry)) : [],
    ),
    networkSettings:
      typeof row.network_settings === "object" && row.network_settings !== null
        ? (row.network_settings as AiProviderNetworkSettings)
        : {},
    status: String(row.status) as SafeAiProviderConnection["status"],
    scopeType: String(row.scope_type),
    scopeId: String(row.scope_id),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    revokedAt: isoOrNull(row.revoked_at),
  }));
}

export async function listExecutableModels(
  client: SessionQueryClient,
  query: AiProviderListQuery,
): Promise<SafeAiExecutableModel[]> {
  const params: unknown[] = [];
  let where = "model.tenant_id = bomi.current_tenant_id()";
  if (query.scopeType && query.scopeId) {
    params.push(query.scopeType, query.scopeId);
    where += ` AND model.scope_type = $${params.length - 1} AND model.scope_id = $${params.length}::uuid`;
  }
  const result = await client.query<Record<string, unknown>>(
    `SELECT model.id, model.connection_id, connection.name AS connection_name,
            connection.provider_key, connection.ownership, model.model_key,
            model.display_name, model.capabilities, model.context_window_tokens,
            model.max_output_tokens, model.input_cost_per_million_usd,
            model.output_cost_per_million_usd, model.status, model.scope_type,
            model.scope_id, model.created_at
     FROM ai_executable_models AS model
     JOIN ai_provider_connections AS connection
       ON connection.tenant_id = model.tenant_id AND connection.id = model.connection_id
     WHERE ${where}
     ORDER BY model.created_at DESC, model.id
     LIMIT 200`,
    params,
  );
  return result.rows.map((row) => ({
    id: String(row.id),
    connectionId: String(row.connection_id),
    connectionName: String(row.connection_name),
    providerKey: String(row.provider_key) as AiProviderKey,
    ownership: String(row.ownership) as SafeAiExecutableModel["ownership"],
    modelKey: String(row.model_key),
    displayName: String(row.display_name),
    capabilities: Array.isArray(row.capabilities)
      ? row.capabilities.map((entry) => String(entry))
      : [],
    contextWindowTokens: Number(row.context_window_tokens),
    maxOutputTokens: Number(row.max_output_tokens),
    inputCostPerMillionUsd: Number(row.input_cost_per_million_usd),
    outputCostPerMillionUsd: Number(row.output_cost_per_million_usd),
    status: String(row.status) as SafeAiExecutableModel["status"],
    scopeType: String(row.scope_type),
    scopeId: String(row.scope_id),
    createdAt: iso(row.created_at),
  }));
}

function num(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error("Invalid numeric value");
  return parsed;
}

/**
 * Server-internal only. Returns encrypted credential material for one allowed
 * model. Never serialise this object into an API response, audit payload or log.
 */
export async function readExecutionTarget(
  client: SessionQueryClient,
  input: { modelId: string; scopeType: string; scopeId: string },
): Promise<AiExecutionTarget | null> {
  try {
    const result = await client.query<{ target: unknown }>(
      `SELECT bomi.read_ai_execution_target($1::uuid, $2, $3::uuid) AS target`,
      [input.modelId, input.scopeType, input.scopeId],
    );
    const raw = result.rows[0]?.target;
    if (typeof raw !== "object" || raw === null) return null;
    const record = raw as Record<string, unknown>;
    const credential =
      typeof record.credential === "object" && record.credential !== null
        ? (record.credential as Record<string, unknown>)
        : null;
    if (!credential) return null;
    return {
      modelId: String(record.model_id),
      connectionId: String(record.connection_id),
      providerKey: String(record.provider_key) as AiProviderKey,
      ownership: String(record.ownership) as AiExecutionTarget["ownership"],
      endpointUrl: String(record.endpoint_url),
      modelAllowlist: Array.isArray(record.model_allowlist)
        ? record.model_allowlist.map((entry) => String(entry))
        : [],
      networkSettings:
        typeof record.network_settings === "object" && record.network_settings !== null
          ? (record.network_settings as AiProviderNetworkSettings)
          : {},
      modelKey: String(record.model_key),
      capabilities: Array.isArray(record.capabilities)
        ? record.capabilities.map((entry) => String(entry))
        : [],
      maxOutputTokens: num(record.max_output_tokens),
      inputCostPerMillionUsd: num(record.input_cost_per_million_usd),
      outputCostPerMillionUsd: num(record.output_cost_per_million_usd),
      credential: {
        ciphertext: String(credential.ciphertext),
        iv: String(credential.iv),
        tag: String(credential.tag),
        keyVersion: num(credential.key_version),
        fingerprint: String(credential.fingerprint),
      },
    };
  } catch (error) {
    mapDatabaseError(error);
  }
}

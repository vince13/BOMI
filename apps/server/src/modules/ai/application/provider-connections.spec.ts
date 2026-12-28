import {
  archiveExecutableModel,
  createExecutableModel,
  createProviderConnection,
  listProviderConnections,
  readExecutionTarget,
  revokeProviderConnection,
  rotateProviderCredential,
  updateProviderConnection,
} from "./provider-connections";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

const KEY = "ab".repeat(32);
const CONNECTION_ID = "11111111-1111-4111-8111-111111111111";
const MODEL_ID = "22222222-2222-4222-8222-222222222222";
const SCOPE_ID = "33333333-3333-4333-8333-333333333333";
const TENANT_ID = "44444444-4444-4444-8444-444444444444";
const SECRET = "sk-or-very-secret-key-value-123456789";

interface CapturedCall {
  sql: string;
  params: readonly unknown[];
}

function fakeClient(
  options: {
    rows?: Record<string, Record<string, unknown>[]>;
    error?: unknown;
  } = {},
) {
  const calls: CapturedCall[] = [];
  const client: SessionQueryClient = {
    query: async <Row extends Record<string, unknown>>(
      sql: string,
      params: readonly unknown[] = [],
    ) => {
      calls.push({ sql, params });
      if (options.error) throw options.error;
      const key = Object.keys(options.rows ?? {}).find((needle) => sql.includes(needle));
      return { rows: ((key ? options.rows?.[key] : []) ?? []) as Row[] };
    },
  };
  return { client, calls };
}

const CREATE_INPUT = {
  name: "Team OpenRouter",
  providerKey: "openrouter" as const,
  ownership: "business_owned" as const,
  endpointUrl: "https://openrouter.ai/api/v1",
  apiKey: SECRET,
  modelAllowlist: ["openai/gpt-4.1-mini"],
  scopeType: "business" as const,
  scopeId: SCOPE_ID,
};

describe("AI provider connection service", () => {
  const original = { ...process.env };
  beforeEach(() => {
    process.env.AI_CREDENTIAL_KEY = KEY;
    delete process.env.AI_CREDENTIAL_KEYS;
    delete process.env.AI_CREDENTIAL_KEY_VERSION;
  });
  afterEach(() => {
    process.env = { ...original };
  });

  it("encrypts the provider key before the RPC and returns only the connection id", async () => {
    const { client, calls } = fakeClient({
      rows: { create_ai_provider_connection: [{ connection_id: CONNECTION_ID }] },
    });
    const result = await createProviderConnection(client, CREATE_INPUT, TENANT_ID);
    expect(result).toEqual({ ok: true, id: CONNECTION_ID });
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain(SECRET);
    const params = calls[0]!.params;
    expect(JSON.stringify(params)).not.toContain(SECRET);
    expect(calls[0]!.sql).toContain("bomi.create_ai_provider_connection");
    // ciphertext, iv, tag, key version, fingerprint are parameters 9..13
    expect(params[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(String(params[9]).length).toBeGreaterThan(16);
    expect(Number(params[12])).toBe(1);
    expect(String(params[13])).toHaveLength(16);
  });

  it("fails closed when the dedicated AI credential key is missing", async () => {
    delete process.env.AI_CREDENTIAL_KEY;
    const { client, calls } = fakeClient();
    await expect(createProviderConnection(client, CREATE_INPUT, TENANT_ID)).rejects.toMatchObject({
      status: 503,
      code: "ai_credential_key_not_configured",
    });
    expect(calls).toHaveLength(0);
  });

  it("rotates and revokes without ever returning or logging the secret", async () => {
    process.env.AI_CREDENTIAL_KEYS = JSON.stringify({ "1": "11".repeat(32), "2": KEY });
    process.env.AI_CREDENTIAL_KEY_VERSION = "2";
    const rotated = fakeClient({
      rows: { rotate_ai_provider_credential: [{ credential_id: CONNECTION_ID }] },
    });
    const rotatedResult = await rotateProviderCredential(
      rotated.client,
      {
        connectionId: CONNECTION_ID,
        apiKey: SECRET,
      },
      TENANT_ID,
    );
    expect(rotatedResult).toEqual({ ok: true, credentialId: CONNECTION_ID });
    expect(JSON.stringify(rotated.calls[0]!.params)).not.toContain(SECRET);
    expect(Number(rotated.calls[0]!.params[4])).toBe(2);
    expect(JSON.stringify(rotatedResult)).not.toContain(SECRET);

    const revoked = fakeClient();
    await expect(revokeProviderConnection(revoked.client, CONNECTION_ID)).resolves.toEqual({
      ok: true,
    });
    expect(revoked.calls[0]!.sql).toContain("revoke_ai_provider_connection");
  });

  it("archives executable models through the database function", async () => {
    const archived = fakeClient({ rows: { "archive_ai_executable_model": [{ model_id: MODEL_ID }] } });
    await expect(archiveExecutableModel(archived.client, MODEL_ID)).resolves.toEqual({
      ok: true,
      id: MODEL_ID,
    });
    expect(archived.calls[0]!.sql).toContain("archive_ai_executable_model");
  });

  it("maps database permission and validation errors to safe API exceptions", async () => {
    const denied = fakeClient({ error: { code: "42501", message: "contains detail" } });
    await expect(
      createProviderConnection(denied.client, CREATE_INPUT, TENANT_ID),
    ).rejects.toMatchObject({
      status: 403,
      code: "permission_denied",
    });
    const invalid = fakeClient({ error: { code: "23514" } });
    await expect(
      createExecutableModel(invalid.client, {
        connectionId: CONNECTION_ID,
        modelKey: "openai/gpt-4.1-mini",
        displayName: "GPT-4.1 mini",
        capabilities: ["structured_output", "analysis", "citations"],
        contextWindowTokens: 128_000,
        maxOutputTokens: 4_096,
        inputCostPerMillionUsd: 0.4,
        outputCostPerMillionUsd: 1.6,
      }),
    ).rejects.toMatchObject({ status: 400, code: "ai_configuration_invalid" });
    const allowlistConflict = fakeClient({
      error: {
        code: "23514",
        message: "active executable models still use removed allowlist keys",
      },
    });
    await expect(
      updateProviderConnection(allowlistConflict.client, CONNECTION_ID, {
        name: "Team OpenRouter",
        endpointUrl: "https://openrouter.ai/api/v1",
        modelAllowlist: ["other/model"],
        network: {},
      }),
    ).rejects.toMatchObject({ status: 400, code: "ai_provider_allowlist_active_models" });
  });

  it("lists only safe metadata and never credential columns", async () => {
    const { client, calls } = fakeClient({
      rows: {
        "FROM ai_provider_connections": [
          {
            id: CONNECTION_ID,
            name: "Team OpenRouter",
            provider_key: "openrouter",
            ownership: "business_owned",
            endpoint_url: "https://openrouter.ai/api/v1",
            model_allowlist: ["openai/gpt-4.1-mini"],
            network_settings: {},
            status: "active",
            scope_type: "business",
            scope_id: SCOPE_ID,
            created_at: "2026-12-26T10:00:00.000Z",
            updated_at: "2026-12-26T10:00:00.000Z",
            revoked_at: null,
          },
        ],
      },
    });
    const connections = await listProviderConnections(client, {
      scopeType: "business",
      scopeId: SCOPE_ID,
    });
    expect(connections).toHaveLength(1);
    expect(connections[0]).toMatchObject({ id: CONNECTION_ID, providerKey: "openrouter" });
    expect(calls[0]!.sql).not.toMatch(/ciphertext|\biv\b|\btag\b|fingerprint/i);
    expect(calls[0]!.params).toEqual(["business", SCOPE_ID]);
    expect(JSON.stringify(connections)).not.toContain(SECRET);
  });

  it("returns encrypted execution material only for the server worker and never plaintext", async () => {
    const { client } = fakeClient({
      rows: {
        read_ai_execution_target: [
          {
            target: {
              model_id: MODEL_ID,
              connection_id: CONNECTION_ID,
              provider_key: "openrouter",
              ownership: "business_owned",
              endpoint_url: "https://openrouter.ai/api/v1",
              model_allowlist: ["openai/gpt-4.1-mini"],
              network_settings: {},
              model_key: "openai/gpt-4.1-mini",
              capabilities: ["structured_output", "analysis", "citations"],
              max_output_tokens: 2400,
              input_cost_per_million_usd: "0.400000",
              output_cost_per_million_usd: "1.600000",
              credential: {
                ciphertext: "ciphertext",
                iv: "iv",
                tag: "tag",
                key_version: 1,
                fingerprint: "0123456789abcdef",
              },
            },
          },
        ],
      },
    });
    const target = await readExecutionTarget(client, {
      modelId: MODEL_ID,
      scopeType: "business",
      scopeId: SCOPE_ID,
    });
    expect(target?.credential).toEqual({
      ciphertext: "ciphertext",
      iv: "iv",
      tag: "tag",
      keyVersion: 1,
      fingerprint: "0123456789abcdef",
    });
    expect(target?.inputCostPerMillionUsd).toBe(0.4);
  });
});

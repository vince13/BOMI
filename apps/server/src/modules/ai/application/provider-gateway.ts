import {
  normalizeModelAllowlistEntries,
  type AiProviderKey,
  type AiProviderNetworkSettings,
} from "@bomi/validation";
import {
  AiProviderResponseError,
  getAiProviderAdapter,
  type AiChatRequest,
  type AiProviderResponse,
  type AiRawHttpResponse,
} from "./provider-adapters";
import {
  AiEndpointPolicyError,
  assertAiEndpointAllowed,
  type HostResolver,
} from "./provider-endpoint-security";
import {
  AiTransportError,
  SecureAiHttpTransport,
  type AiHttpTransport,
} from "./provider-transport";

export class AiProviderGatewayError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
    readonly status?: number,
  ) {
    super("The AI provider request did not succeed.");
    this.name = "AiProviderGatewayError";
  }
}

export interface AiProviderConnectionRuntime {
  id: string;
  providerKey: AiProviderKey;
  endpointUrl: string;
  modelAllowlist: readonly string[];
  network?: AiProviderNetworkSettings;
  ownership: "business_owned" | "platform_managed";
}

export interface AiProviderCompletionInput {
  connection: AiProviderConnectionRuntime;
  apiKey: string;
  request: AiChatRequest & { timeoutMs?: number };
  signal?: AbortSignal;
}

/**
 * Single server-side boundary for outbound provider traffic. Business modules
 * and task handlers never call a provider SDK or hold a credential directly.
 */
export class AiProviderGateway {
  constructor(
    private readonly dependencies: {
      transport?: AiHttpTransport;
      resolveHost?: HostResolver;
    } = {},
  ) {}

  async complete(input: AiProviderCompletionInput): Promise<AiProviderResponse> {
    const { connection, apiKey, request } = input;
    if (!apiKey) {
      throw new AiProviderGatewayError("provider_credential_missing", false);
    }
    const allowlisted = normalizeModelAllowlistEntries([...connection.modelAllowlist]);
    if (!allowlisted.includes(request.model)) {
      throw new AiProviderGatewayError("provider_model_not_allowed", false);
    }
    const adapter = getAiProviderAdapter(connection.providerKey);
    if (!adapter) {
      throw new AiProviderGatewayError("provider_adapter_unavailable", false);
    }
    let policy;
    try {
      policy = await assertAiEndpointAllowed({
        endpointUrl: connection.endpointUrl,
        providerKey: connection.providerKey,
        ...(connection.network ? { network: connection.network } : {}),
        ...(this.dependencies.resolveHost ? { resolveHost: this.dependencies.resolveHost } : {}),
      });
    } catch (error) {
      if (error instanceof AiEndpointPolicyError) {
        throw new AiProviderGatewayError(error.code, false);
      }
      throw new AiProviderGatewayError("endpoint_invalid", false);
    }
    let httpRequest;
    try {
      httpRequest = adapter.buildRequest({
        endpointUrl: connection.endpointUrl,
        apiKey,
        request: {
          model: request.model,
          systemPrompt: request.systemPrompt,
          userPrompt: request.userPrompt,
          maxOutputTokens: request.maxOutputTokens,
          ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
          ...(request.jsonObjectOutput !== undefined
            ? { jsonObjectOutput: request.jsonObjectOutput }
            : {}),
          ...(request.disableReasoning !== undefined
            ? { disableReasoning: request.disableReasoning }
            : {}),
        },
      });
    } catch {
      throw new AiProviderGatewayError("provider_request_invalid", false);
    }
    const transport = this.dependencies.transport ?? new SecureAiHttpTransport();
    let raw: AiRawHttpResponse;
    try {
      raw = await transport.postJson({
        url: httpRequest.url,
        headers: httpRequest.headers,
        body: httpRequest.body,
        timeoutMs: request.timeoutMs
          ? Math.min(policy.timeoutMs, Math.max(1_000, request.timeoutMs))
          : policy.timeoutMs,
        maxResponseBytes: policy.maxResponseBytes,
        addresses: policy.addresses,
        ...(input.signal ? { signal: input.signal } : {}),
      });
    } catch (error) {
      if (error instanceof AiTransportError) {
        throw new AiProviderGatewayError(error.code, error.retryable);
      }
      throw new AiProviderGatewayError("provider_network_error", true);
    }
    try {
      return adapter.parseResponse(raw);
    } catch (error) {
      if (error instanceof AiProviderResponseError) {
        throw new AiProviderGatewayError(error.code, error.retryable, error.status);
      }
      throw new AiProviderGatewayError("provider_response_invalid", false);
    }
  }
}

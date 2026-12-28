import {
  getAiProviderAdapter,
  implementedAiProviderKeys,
  type AiRawHttpResponse,
} from "./provider-adapters";
import { AiProviderGateway, AiProviderGatewayError } from "./provider-gateway";
import type { AiHttpTransport } from "./provider-transport";

const publicResolver = async () => [{ address: "104.18.2.10", family: 4 }];

const CONNECTION = {
  id: "connection-1",
  providerKey: "openrouter" as const,
  endpointUrl: "https://openrouter.ai/api/v1",
  modelAllowlist: ["openai/gpt-4.1-mini"],
  ownership: "business_owned" as const,
};

function completionBody() {
  return JSON.stringify({
    id: "gen-123",
    model: "openai/gpt-4.1-mini",
    choices: [
      {
        finish_reason: "stop",
        message: { role: "assistant", content: JSON.stringify({ summary: "ok" }) },
      },
    ],
    usage: {
      prompt_tokens: 120,
      completion_tokens: 45,
      total_tokens: 165,
      prompt_tokens_details: { cached_tokens: 20 },
      cost: 0.0012,
    },
  });
}

describe("AI provider adapters and gateway", () => {
  it("registers only the three implemented adapters", () => {
    expect(implementedAiProviderKeys().sort()).toEqual(["groq", "openai_compatible", "openrouter"]);
    expect(getAiProviderAdapter("gemini")).toBeUndefined();
  });

  it("builds an OpenRouter request with structured output and parses usage and cost", async () => {
    const captured: {
      headers?: Record<string, string>;
      body?: Record<string, unknown>;
    } = {};
    const transport: AiHttpTransport = {
      postJson: async (request) => {
        captured.headers = request.headers;
        captured.body = JSON.parse(request.body) as Record<string, unknown>;
        return {
          status: 200,
          headers: { "x-request-id": "req-openrouter-1" },
          bodyText: completionBody(),
        };
      },
    };
    const gateway = new AiProviderGateway({ transport, resolveHost: publicResolver });
    const response = await gateway.complete({
      connection: CONNECTION,
      apiKey: "sk-or-secret-key",
      request: {
        model: "openai/gpt-4.1-mini",
        systemPrompt: "Return JSON only.",
        userPrompt: "Analyse supplied records.",
        maxOutputTokens: 1_000,
      },
    });
    expect(captured.headers?.Authorization).toBe("Bearer sk-or-secret-key");
    expect(captured.body?.model).toBe("openai/gpt-4.1-mini");
    expect(captured.body?.response_format).toEqual({ type: "json_object" });
    expect(captured.body?.usage).toEqual({ include: true });
    expect(captured.body?.reasoning).toBeUndefined();
    expect(response.content).toContain('"summary":"ok"');
    expect(response.usage).toEqual({
      inputTokens: 120,
      outputTokens: 45,
      totalTokens: 165,
      cachedInputTokens: 20,
      providerReportedCostUsd: 0.0012,
    });
    expect(response.providerRequestId).toBe("req-openrouter-1");
  });

  it("omits structured JSON output for connectivity-style probes", async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const transport: AiHttpTransport = {
      postJson: async (request) => {
        capturedBody = JSON.parse(request.body) as Record<string, unknown>;
        return { status: 200, headers: {}, bodyText: completionBody() };
      },
    };
    const gateway = new AiProviderGateway({ transport, resolveHost: publicResolver });
    await gateway.complete({
      connection: CONNECTION,
      apiKey: "sk-or-secret-key",
      request: {
        model: "openai/gpt-4.1-mini",
        systemPrompt: "Reply briefly.",
        userPrompt: "ping",
        maxOutputTokens: 64,
        jsonObjectOutput: false,
        disableReasoning: true,
      },
    });
    expect(capturedBody?.response_format).toBeUndefined();
    expect(capturedBody?.reasoning).toEqual({ enabled: false });
  });

  it("allows operators to disable OpenRouter reasoning for reasoning-default models", async () => {
    const previous = process.env.AI_OPENROUTER_DISABLE_REASONING;
    process.env.AI_OPENROUTER_DISABLE_REASONING = "true";
    try {
      let capturedBody: Record<string, unknown> | undefined;
      const transport: AiHttpTransport = {
        postJson: async (request) => {
          capturedBody = JSON.parse(request.body) as Record<string, unknown>;
          return { status: 200, headers: {}, bodyText: completionBody() };
        },
      };
      const gateway = new AiProviderGateway({ transport, resolveHost: publicResolver });
      await gateway.complete({
        connection: CONNECTION,
        apiKey: "sk-or-secret-key",
        request: {
          model: "openai/gpt-4.1-mini",
          systemPrompt: "Return JSON only.",
          userPrompt: "Analyse supplied records.",
          maxOutputTokens: 1_000,
        },
      });
      expect(capturedBody?.reasoning).toEqual({ enabled: false });
      expect(capturedBody?.response_format).toEqual({ type: "json_object" });
    } finally {
      if (previous === undefined) delete process.env.AI_OPENROUTER_DISABLE_REASONING;
      else process.env.AI_OPENROUTER_DISABLE_REASONING = previous;
    }
  });

  it("builds Groq requests against the approved host", async () => {
    let url = "";
    const transport: AiHttpTransport = {
      postJson: async (request) => {
        url = request.url;
        return { status: 200, headers: {}, bodyText: completionBody() };
      },
    };
    const gateway = new AiProviderGateway({ transport, resolveHost: publicResolver });
    await gateway.complete({
      connection: {
        ...CONNECTION,
        providerKey: "groq",
        endpointUrl: "https://api.groq.com/openai/v1",
      },
      apiKey: "gsk-example",
      request: {
        model: "openai/gpt-4.1-mini",
        systemPrompt: "s",
        userPrompt: "u",
        maxOutputTokens: 100,
      },
    });
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
  });

  it("maps provider errors without exposing response bodies or secrets", async () => {
    const cases: Array<[number, string, boolean]> = [
      [429, "provider_rate_limited", true],
      [503, "provider_unavailable", true],
      [401, "provider_auth_failed", false],
      [400, "provider_request_rejected", false],
    ];
    for (const [status, code, retryable] of cases) {
      const transport: AiHttpTransport = {
        postJson: async () => ({
          status,
          headers: {},
          bodyText: JSON.stringify({ error: { message: "echo sk-or-secret-key-in-body" } }),
        }),
      };
      const gateway = new AiProviderGateway({ transport, resolveHost: publicResolver });
      await expect(
        gateway.complete({
          connection: CONNECTION,
          apiKey: "sk-or-secret-key",
          request: {
            model: "openai/gpt-4.1-mini",
            systemPrompt: "s",
            userPrompt: "u",
            maxOutputTokens: 100,
          },
        }),
      ).rejects.toMatchObject({ code, retryable });
      try {
        await gateway.complete({
          connection: CONNECTION,
          apiKey: "sk-or-secret-key",
          request: {
            model: "openai/gpt-4.1-mini",
            systemPrompt: "s",
            userPrompt: "u",
            maxOutputTokens: 100,
          },
        });
      } catch (error) {
        expect(String(error)).not.toContain("sk-or-secret-key");
        expect(JSON.stringify(error)).not.toContain("sk-or-secret-key");
      }
    }
  });

  it("refuses a model that is not on the connection allowlist before outbound traffic", async () => {
    let sent = false;
    const transport: AiHttpTransport = {
      postJson: async () => {
        sent = true;
        return { status: 200, headers: {}, bodyText: completionBody() } as AiRawHttpResponse;
      },
    };
    const gateway = new AiProviderGateway({ transport, resolveHost: publicResolver });
    await expect(
      gateway.complete({
        connection: CONNECTION,
        apiKey: "sk-or-secret-key",
        request: {
          model: "unapproved/model",
          systemPrompt: "s",
          userPrompt: "u",
          maxOutputTokens: 100,
        },
      }),
    ).rejects.toBeInstanceOf(AiProviderGatewayError);
    expect(sent).toBe(false);
  });

  it("requires an explicit allowlist for private OpenAI-compatible endpoints", async () => {
    const transport: AiHttpTransport = {
      postJson: async () => ({ status: 200, headers: {}, bodyText: completionBody() }),
    };
    const gateway = new AiProviderGateway({ transport, resolveHost: publicResolver });
    const request = {
      connection: {
        ...CONNECTION,
        providerKey: "openai_compatible" as const,
        endpointUrl: "https://private.business.example/v1",
        modelAllowlist: ["private-model"],
      },
      apiKey: "private-secret",
      request: {
        model: "private-model",
        systemPrompt: "s",
        userPrompt: "u",
        maxOutputTokens: 100,
      },
    };
    await expect(gateway.complete(request)).rejects.toMatchObject({
      code: "endpoint_not_allowlisted",
      retryable: false,
    });
    const allowed = await gateway.complete({
      ...request,
      connection: {
        ...request.connection,
        network: { allowedHosts: ["private.business.example"] },
      },
    });
    expect(allowed.usage.totalTokens).toBe(165);
  });

  it("classifies malformed JSON and missing choices as non-retryable provider failures", async () => {
    for (const bodyText of ["not-json", JSON.stringify({ choices: [] })]) {
      const transport: AiHttpTransport = {
        postJson: async () => ({ status: 200, headers: {}, bodyText }),
      };
      const gateway = new AiProviderGateway({ transport, resolveHost: publicResolver });
      await expect(
        gateway.complete({
          connection: CONNECTION,
          apiKey: "sk-or-secret-key",
          request: {
            model: "openai/gpt-4.1-mini",
            systemPrompt: "s",
            userPrompt: "u",
            maxOutputTokens: 100,
          },
        }),
      ).rejects.toMatchObject({ code: "provider_response_invalid", retryable: false });
    }
  });
});

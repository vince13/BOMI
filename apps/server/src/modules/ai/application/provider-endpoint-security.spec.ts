import {
  AiEndpointPolicyError,
  assertAiEndpointAllowed,
  buildChatCompletionsUrl,
  isPrivateOrReservedIp,
} from "./provider-endpoint-security";

const publicResolver = async () => [{ address: "104.18.2.10", family: 4 }];

describe("AI provider endpoint security", () => {
  it("classifies private, loopback, link-local, metadata and reserved IPs", () => {
    for (const ip of [
      "0.0.0.0",
      "10.1.2.3",
      "100.64.0.1",
      "127.0.0.1",
      "169.254.169.254",
      "172.16.0.1",
      "192.168.1.10",
      "198.18.0.1",
      "224.0.0.1",
      "::",
      "::1",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "ff02::1",
      "::ffff:127.0.0.1",
      "::ffff:169.254.169.254",
      "2001:db8::1",
    ]) {
      expect(isPrivateOrReservedIp(ip)).toBe(true);
    }
    for (const ip of ["8.8.8.8", "1.1.1.1", "104.18.2.10", "2606:4700:4700::1111"]) {
      expect(isPrivateOrReservedIp(ip)).toBe(false);
    }
  });

  it("allows the fixed OpenRouter host on HTTPS with public DNS results", async () => {
    const result = await assertAiEndpointAllowed({
      endpointUrl: "https://openrouter.ai/api/v1",
      providerKey: "openrouter",
      resolveHost: publicResolver,
    });
    expect(result.hostname).toBe("openrouter.ai");
    expect(result.addresses).toEqual(["104.18.2.10"]);
    expect(result.timeoutMs).toBe(20_000);
    expect(result.maxResponseBytes).toBe(512 * 1_024);
  });

  it("rejects HTTP, embedded credentials, lookalike provider hosts and non-allowlisted hosts", async () => {
    const cases = [
      ["http://openrouter.ai/api/v1", "openrouter", "endpoint_not_https"],
      ["https://user:pass@openrouter.ai/api/v1", "openrouter", "endpoint_invalid"],
      ["https://openrouter.ai.evil.example/api/v1", "openrouter", "endpoint_not_allowlisted"],
      ["https://api.openai.com/v1", "groq", "endpoint_not_allowlisted"],
      ["https://api.example.com/v1", "openai_compatible", "endpoint_not_allowlisted"],
    ] as const;
    for (const [endpointUrl, providerKey, code] of cases) {
      await expect(
        assertAiEndpointAllowed({ endpointUrl, providerKey, resolveHost: publicResolver }),
      ).rejects.toMatchObject({ code });
    }
  });

  it("blocks DNS answers that point at private, metadata or reserved ranges", async () => {
    for (const address of [
      "127.0.0.1",
      "169.254.169.254",
      "10.0.0.5",
      "::ffff:10.0.0.5",
      "fc00::1",
    ]) {
      await expect(
        assertAiEndpointAllowed({
          endpointUrl: "https://openrouter.ai/api/v1",
          providerKey: "openrouter",
          resolveHost: async () => [{ address, family: address.includes(":") ? 6 : 4 }],
        }),
      ).rejects.toBeInstanceOf(AiEndpointPolicyError);
    }
  });

  it("requires explicit allowlisting for private endpoints and only permits private IPs when opted in", async () => {
    const base = {
      endpointUrl: "https://ai.business.example/v1",
      providerKey: "openai_compatible" as const,
    };
    await expect(
      assertAiEndpointAllowed({ ...base, resolveHost: publicResolver }),
    ).rejects.toMatchObject({ code: "endpoint_not_allowlisted" });

    const allowlist = { allowedHosts: ["ai.business.example"] };
    const publicResult = await assertAiEndpointAllowed({
      ...base,
      network: allowlist,
      resolveHost: publicResolver,
    });
    expect(publicResult.addresses).toEqual(["104.18.2.10"]);

    await expect(
      assertAiEndpointAllowed({
        ...base,
        network: allowlist,
        resolveHost: async () => [{ address: "10.20.30.40", family: 4 }],
      }),
    ).rejects.toMatchObject({ code: "endpoint_private_network_blocked" });

    const privateResult = await assertAiEndpointAllowed({
      ...base,
      network: { ...allowlist, allowPrivateNetwork: true },
      resolveHost: async () => [{ address: "10.20.30.40", family: 4 }],
    });
    expect(privateResult.allowPrivateNetwork).toBe(true);

    await expect(
      assertAiEndpointAllowed({
        endpointUrl: "https://api.groq.com/openai/v1",
        providerKey: "groq",
        network: { allowPrivateNetwork: true },
        resolveHost: publicResolver,
      }),
    ).rejects.toMatchObject({ code: "endpoint_not_allowlisted" });
  });

  it("blocks localhost and metadata hostnames even when explicitly allowlisted", async () => {
    for (const host of ["localhost", "metadata.google.internal", "svc.local"]) {
      await expect(
        assertAiEndpointAllowed({
          endpointUrl: `https://${host}/v1`,
          providerKey: "openai_compatible",
          network: { allowedHosts: [host], allowPrivateNetwork: true },
          resolveHost: async () => [{ address: "10.0.0.1", family: 4 }],
        }),
      ).rejects.toMatchObject({ code: "endpoint_private_network_blocked" });
    }
  });

  it("fails closed on DNS resolution failures and clamps configured limits", async () => {
    await expect(
      assertAiEndpointAllowed({
        endpointUrl: "https://openrouter.ai/api/v1",
        providerKey: "openrouter",
        resolveHost: async () => {
          throw new Error("NXDOMAIN");
        },
      }),
    ).rejects.toMatchObject({ code: "endpoint_resolution_failed" });

    const result = await assertAiEndpointAllowed({
      endpointUrl: "https://openrouter.ai/api/v1",
      providerKey: "openrouter",
      network: { timeoutMs: 999_999, maxResponseBytes: 10 },
      resolveHost: publicResolver,
    });
    expect(result.timeoutMs).toBe(60_000);
    expect(result.maxResponseBytes).toBe(1_024);
  });

  it("builds the chat-completions URL without duplicating the path", () => {
    expect(buildChatCompletionsUrl("https://openrouter.ai/api/v1")).toBe(
      "https://openrouter.ai/api/v1/chat/completions",
    );
    expect(buildChatCompletionsUrl("https://openrouter.ai/api/v1/")).toBe(
      "https://openrouter.ai/api/v1/chat/completions",
    );
    expect(buildChatCompletionsUrl("https://private.example/v1/chat/completions")).toBe(
      "https://private.example/v1/chat/completions",
    );
  });
});

import {
  listProviderModelSuggestions,
  resetProviderModelSuggestionsCacheForTests,
} from "./provider-model-suggestions";

describe("listProviderModelSuggestions", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    resetProviderModelSuggestionsCacheForTests();
  });

  it("returns curated matches for private endpoints", async () => {
    const result = await listProviderModelSuggestions({
      providerKey: "openai_compatible",
      q: "",
      limit: 10,
    });
    expect(result.source).toBe("curated_only");
    expect(result.models).toEqual([]);
    expect(result.catalogUrl).toBeNull();
  });

  it("filters Groq suggestions locally", async () => {
    const result = await listProviderModelSuggestions({
      providerKey: "groq",
      q: "instant",
      limit: 5,
    });
    expect(result.models.some((entry) => entry.id.includes("instant"))).toBe(true);
  });

  it("merges OpenRouter catalog results when the catalog request succeeds", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { id: "vendor/example-model", name: "Example model", description: "Test model" },
          { id: "openai/gpt-4.1-mini", name: "GPT-4.1 mini duplicate" },
        ],
      }),
    });

    const result = await listProviderModelSuggestions({
      providerKey: "openrouter",
      q: "example",
      limit: 10,
    });

    expect(result.source).toBe("catalog");
    expect(result.models[0]?.id).toBe("vendor/example-model");
    expect(global.fetch).toHaveBeenCalledTimes(1);

    await listProviderModelSuggestions({
      providerKey: "openrouter",
      q: "gpt",
      limit: 10,
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("falls back to curated suggestions when OpenRouter catalog fetch fails", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("network down"));

    const result = await listProviderModelSuggestions({
      providerKey: "openrouter",
      q: "gpt-4.1",
      limit: 5,
    });

    expect(result.source).toBe("curated_only");
    expect(result.models.some((entry) => entry.id === "openai/gpt-4.1-mini")).toBe(true);
  });
});
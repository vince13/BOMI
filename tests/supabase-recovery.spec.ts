import { supabasePasswordRecovery } from "../apps/web/src/lib/supabase-auth.server";

const config = { url: "https://example.supabase.co", anonKey: "anon" };
const redirectTo = "https://bomi-murex.vercel.app/auth/callback";

function response(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("Supabase password recovery", () => {
  afterEach(() => jest.restoreAllMocks());

  it("sends the email and redirect without exposing account state", async () => {
    const fetchMock = jest
      .spyOn(global, "fetch")
      .mockResolvedValue(response(200, {}) as unknown as Response);
    const result = await supabasePasswordRecovery(config, "user@example.com", redirectTo);
    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("https://example.supabase.co/auth/v1/recover");
    const body = JSON.parse(String((init as RequestInit).body)) as Record<string, string>;
    expect(body.email).toBe("user@example.com");
    expect(body.redirect_to).toBe(redirectTo);
  });

  it("returns a clear rate-limit message", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue(response(429, {}) as unknown as Response);
    await expect(supabasePasswordRecovery(config, "user@example.com", redirectTo)).resolves.toEqual(
      {
        error: "Too many reset requests. Try again later.",
      },
    );
  });

  it("returns the provider message for other failures", async () => {
    jest
      .spyOn(global, "fetch")
      .mockResolvedValue(response(400, { msg: "Email not authorized" }) as unknown as Response);
    await expect(supabasePasswordRecovery(config, "user@example.com", redirectTo)).resolves.toEqual(
      {
        error: "Email not authorized",
      },
    );
  });
});

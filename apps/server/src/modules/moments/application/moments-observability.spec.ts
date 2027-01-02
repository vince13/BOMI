import { sanitizeMomentsLogFields } from "./moments-observability";

describe("Moments operational log sanitizer", () => {
  it("drops tokens, sessions, object keys, secrets and contact data", () => {
    const safe = sanitizeMomentsLogFields({
      eventId: "event-1",
      reason: "checksum_mismatch",
      uploadToken: "secret",
      shareToken: "secret",
      uploadSessionId: "secret",
      sessionId: "secret",
      objectKey: "tenant/moments/private.jpg",
      bucket: "private",
      authorization: "Bearer secret",
      shareUrl: "https://example.test/secret",
      requesterEmail: "guest@example.test",
      requesterContact: "phone",
      purgedMedia: 2,
      scannedSessions: 4,
      nested: { token: "secret" } as unknown as string,
    });
    expect(safe).toEqual({
      eventId: "event-1",
      reason: "checksum_mismatch",
      purgedMedia: 2,
      scannedSessions: 4,
    });
    expect(JSON.stringify(safe)).not.toContain("secret");
  });
});

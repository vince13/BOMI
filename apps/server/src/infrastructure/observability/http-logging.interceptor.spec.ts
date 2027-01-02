import { safeHttpLogPath } from "./http-logging.interceptor";

describe("HTTP log path redaction", () => {
  it("redacts guest upload tokens and session ids", () => {
    expect(
      safeHttpLogPath(
        "/api/v1/moments/public/upload/SECRET-TOKEN-0123456789abcdef/sessions/11111111-1111-4111-8111-111111111111/complete?x=1",
      ),
    ).toBe("/api/v1/moments/public/upload/:token/sessions/:session/complete");
    expect(
      safeHttpLogPath(
        "/api/v1/moments/public/shares/SECRET-SHARE-TOKEN-0123456789abcdef/media/MOM-A1A1A1A1A1/download?x=1",
      ),
    ).toBe("/api/v1/moments/public/shares/:token/media/MOM-A1A1A1A1A1/download");
    expect(safeHttpLogPath("/api/v1/moments/events")).toBe("/api/v1/moments/events");
  });
});

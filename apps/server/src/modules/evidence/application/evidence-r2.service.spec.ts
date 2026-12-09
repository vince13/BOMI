import { EvidenceR2Service } from "./evidence-r2.service";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

describe("EvidenceR2Service", () => {
  const service = new EvidenceR2Service();

  it("reports storage status from environment", () => {
    const status = service.storageStatus();
    expect(typeof status.r2Configured).toBe("boolean");
    expect(typeof status.uploadSupported).toBe("boolean");
  });

  it("refuses download intent when the evidence row is hidden", async () => {
    const client: SessionQueryClient = {
      query: async () => ({ rows: [] }),
    };
    await expect(service.createDownloadIntent(client, "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee")).rejects.toBeInstanceOf(
      ApiException,
    );
  });
});
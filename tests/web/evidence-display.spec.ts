import {
  evidenceDownloadFileName,
  evidenceFileLabel,
} from "../../apps/web/src/lib/evidence-display";
import { mapDownloadErrorMessage } from "../../apps/web/src/lib/evidence-download.client";

describe("evidence display", () => {
  it("uses the leaf segment of object keys as the label", () => {
    expect(evidenceFileLabel("tenant/evidence/uuid/invoice-scan.pdf")).toBe("invoice-scan.pdf");
  });

  it("adds a sensible extension when the key has none", () => {
    expect(
      evidenceDownloadFileName({
        object_key: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/evidence/x/report",
        content_type: "application/pdf",
      }),
    ).toBe("report.pdf");
  });
});

describe("mapDownloadErrorMessage", () => {
  it("maps permission denial", () => {
    expect(mapDownloadErrorMessage("evidence_access_not_granted")).toContain("evidence.read");
  });
});
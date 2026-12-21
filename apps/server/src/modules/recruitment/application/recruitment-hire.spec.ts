import { hireCreatesWorkforceRecords } from "./recruitment-domain";
import { recruitmentPublicApplicationSchema } from "@bomi/validation";

describe("recruitment hire boundary", () => {
  it("does not treat a submitted application as a workforce record", () => {
    const parsed = recruitmentPublicApplicationSchema.parse({
      openingSlug: "baker",
      fullName: "Disposable Candidate",
      email: "candidate@example.test",
      phone: "08000000000",
      location: "Okposi",
      experience: "1-2 years",
      availability: "Immediately",
      message: "Disposable fixture used only to validate recruitment intake fields.",
      consent: true,
      privacyNoticeVersion: "draft-owner-review-63843-2026-12-21",
    });
    expect(parsed.openingSlug).toBe("baker");
    expect(hireCreatesWorkforceRecords()).toBe(false);
  });

  it("rejects public intake without recorded consent", () => {
    const result = recruitmentPublicApplicationSchema.safeParse({
      openingSlug: "baker",
      fullName: "Disposable Candidate",
      email: "candidate@example.test",
      phone: "08000000000",
      location: "Okposi",
      experience: "1-2 years",
      availability: "Immediately",
      message: "Disposable fixture used only to validate recruitment intake fields.",
      consent: false,
      privacyNoticeVersion: "draft-owner-review-63843-2026-12-21",
    });
    expect(result.success).toBe(false);
  });
});

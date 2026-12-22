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
      privacyNoticeVersion: "1.0",
    });
    expect(parsed.openingSlug).toBe("baker");
    expect(hireCreatesWorkforceRecords()).toBe(false);
  });

  it("allows public intake without optional consent checkbox", () => {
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
      privacyNoticeVersion: "1.0",
    });
    expect(result.success).toBe(true);
  });
});

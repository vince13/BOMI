import {
  applicationFingerprint,
  assertCvContent,
  assertCvUpload,
  canTransitionStage,
  detectCvContentType,
  hireCreatesWorkforceRecords,
  overviewCounts,
  privateRecruitmentObjectKey,
  publicOpeningView,
  stageRequiresReason,
} from "./recruitment-domain";

describe("recruitment domain", () => {
  it("keeps a hired application from creating workforce records", () => {
    expect(hireCreatesWorkforceRecords()).toBe(false);
    expect(canTransitionStage("offer", "hired")).toBe(true);
    expect(canTransitionStage("hired", "under_review")).toBe(false);
  });

  it("allows the initial pipeline and terminal outcomes", () => {
    expect(canTransitionStage("new", "under_review")).toBe(true);
    expect(canTransitionStage("new", "hired")).toBe(false);
    expect(canTransitionStage("interview", "rejected")).toBe(true);
    expect(stageRequiresReason("rejected")).toBe(true);
    expect(stageRequiresReason("withdrawn")).toBe(true);
    expect(stageRequiresReason("shortlisted")).toBe(false);
  });

  it("builds a stable duplicate fingerprint from business, opening and email", () => {
    expect(
      applicationFingerprint({
        businessId: "4f7342ef-3379-48dc-94df-ec7c6329c752",
        openingSlug: "Baker",
        email: " Applicant@Example.TEST ",
      }),
    ).toBe("4f7342ef-3379-48dc-94df-ec7c6329c752:baker:applicant@example.test");
  });

  it("publishes opening fields without internal recruitment data", () => {
    expect(
      publicOpeningView({
        slug: "baker",
        title: "Baker",
        departmentLabel: "Bakery",
        employmentType: "Full-time",
        workPattern: "Early shifts",
        locationLabel: "Okposi",
        summary: "Shape the bread.",
        description: null,
        aboutRole: "Bake consistently.",
        responsibilities: ["Bake bread."],
        requirements: ["Bakery experience."],
        niceToHave: ["Sourdough."],
        reportsTo: "Bakery Lead",
        openingsCount: 1,
      }),
    ).toEqual({
      slug: "baker",
      title: "Baker",
      department: "Bakery",
      employmentType: "Full-time",
      workPattern: "Early shifts",
      location: "Okposi",
      summary: "Shape the bread.",
      description: null,
      aboutRole: "Bake consistently.",
      responsibilities: ["Bake bread."],
      requirements: ["Bakery experience."],
      niceToHave: ["Sourdough."],
      reportsTo: "Bakery Lead",
      openings: 1,
      salaryLabel: null,
      skills: [],
      experienceRequirements: [],
      applicationDeadline: null,
      publishedAt: null,
    });
  });

  it("accepts only private CV types and keys", () => {
    expect(() => assertCvUpload({ contentType: "application/pdf", byteSize: 1200 })).not.toThrow();
    expect(() => assertCvUpload({ contentType: "image/png", byteSize: 1200 })).toThrow(
      "CV file type is not supported.",
    );
    expect(
      privateRecruitmentObjectKey(
        "b98b020f-3696-4309-bf8d-30870d0890fa",
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      ),
    ).toBe(
      "b98b020f-3696-4309-bf8d-30870d0890fa/recruitment/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    );
    expect(
      privateRecruitmentObjectKey(
        "b98b020f-3696-4309-bf8d-30870d0890fa",
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      ),
    ).not.toContain("commerce/");
    expect(
      privateRecruitmentObjectKey(
        "b98b020f-3696-4309-bf8d-30870d0890fa",
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      ).startsWith("tenants/"),
    ).toBe(false);
    const pdf = Buffer.from("%PDF-1.4 disposable");
    expect(detectCvContentType(pdf)).toBe("application/pdf");
    expect(() =>
      assertCvContent({ contentType: "application/pdf", byteSize: pdf.length, bytes: pdf }),
    ).not.toThrow();
    expect(() =>
      assertCvContent({
        contentType: "application/pdf",
        byteSize: 4,
        bytes: Buffer.from("MZ executable"),
      }),
    ).toThrow("CV file content does not match the declared type.");
  });

  it("counts overview stages without mixing hired candidates into workforce totals", () => {
    expect(overviewCounts(["new", "under_review", "hired", "rejected", "withdrawn"])).toEqual({
      total: 5,
      new: 1,
      underReview: 1,
      shortlisted: 0,
      interviews: 0,
      offers: 0,
      hired: 1,
      rejectedOrWithdrawn: 2,
    });
  });
});

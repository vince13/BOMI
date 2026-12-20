import {
  formDraftUpdateSchema,
  formInstanceCreateSchema,
  formMemberShareSchema,
  formPublicSubmitSchema,
  formReviewSchema,
  formShareSchema,
  formVoidSchema,
} from "@bomi/validation";

const scopeId = "11111111-1111-4111-8111-111111111111";

describe("forms validation", () => {
  it("accepts a minimal purchase order draft", () => {
    const parsed = formInstanceCreateSchema.parse({
      templateCode: "purchase_order",
      scopeType: "business",
      scopeId,
      data: { supplier: "Acme" },
    });
    expect(parsed.templateCode).toBe("purchase_order");
  });

  it("requires a scope id unless the scope is tenant", () => {
    expect(() =>
      formInstanceCreateSchema.parse({ templateCode: "purchase_order", scopeType: "business" }),
    ).toThrow();
    expect(() =>
      formInstanceCreateSchema.parse({
        templateCode: "purchase_order",
        scopeType: "tenant",
        scopeId,
      }),
    ).toThrow();
  });

  it("rejects negative totals", () => {
    expect(() =>
      formInstanceCreateSchema.parse({
        templateCode: "purchase_order",
        scopeType: "tenant",
        scopeId: null,
        totals: { total: -1 },
      }),
    ).toThrow();
  });

  it("requires a reason for reject and clarification only", () => {
    const base = { expectedRevision: 2 };
    expect(formReviewSchema.parse({ ...base, decision: "approve" }).decision).toBe("approve");
    expect(() => formReviewSchema.parse({ ...base, decision: "reject" })).toThrow();
    expect(() => formReviewSchema.parse({ ...base, decision: "request-clarification" })).toThrow();
    expect(formReviewSchema.parse({ ...base, decision: "reject", reason: "Short" }).reason).toBe(
      "Short",
    );
  });

  it("bounds the share link lifetime", () => {
    expect(formShareSchema.parse({}).expiresInDays).toBe(7);
    expect(() => formShareSchema.parse({ expiresInDays: 0 })).toThrow();
    expect(() => formShareSchema.parse({ expiresInDays: 31 })).toThrow();
  });

  it("requires a void reason and a revision", () => {
    expect(formVoidSchema.parse({ expectedRevision: 1, reason: "Duplicate" }).reason).toBe(
      "Duplicate",
    );
    expect(() => formVoidSchema.parse({ expectedRevision: 1, reason: " " })).toThrow();
  });

  it("requires a submitter name on public submit", () => {
    expect(() => formPublicSubmitSchema.parse({ data: {}, submitterName: " " })).toThrow();
    expect(
      formPublicSubmitSchema.parse({ data: { supplier: "Acme" }, submitterName: "Cashier" })
        .submitterName,
    ).toBe("Cashier");
  });

  it("requires a revision on draft update", () => {
    expect(() => formDraftUpdateSchema.parse({ data: {} })).toThrow();
  });

  it("accepts sharing a form with more than one team member", () => {
    const parsed = formMemberShareSchema.parse({
      userAccountIds: [
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
      ],
    });
    expect(parsed.userAccountIds).toHaveLength(2);
  });
});

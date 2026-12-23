import {
  onboardingReferenceCreateSchema,
  onboardingReviewCreateSchema,
  onboardingSessionCreateSchema,
  onboardingSourceCreateSchema,
  onboardingSubmitSchema,
} from "./onboarding";

describe("BOMI-IMPL-017 WP02 strict onboarding validation (.strict, no injection)", () => {
  it("session create strict; rejects unknown + injected tenant/actor/owner/status/revision", () => {
    expect(onboardingSessionCreateSchema.safeParse({ scopeType: "tenant" }).success).toBe(true);
    expect(
      onboardingSessionCreateSchema.safeParse({
        scopeType: "business",
        scopeId: "33333333-3333-4333-8333-333333333333",
      }).success,
    ).toBe(true);
    for (const injected of [
      { tenantId: "x" },
      { tenant_id: "x" },
      { actor: "x" },
      { ownerUserAccountId: "x" },
      { owner: "x" },
      { status: "approved" },
      { revision: 5 },
      { submittedBy: "x" },
      { approvedBy: "x" },
      { reviewer: "x" },
      { role: "x" },
      { permission: "x" },
    ]) {
      expect(
        onboardingSessionCreateSchema.safeParse({ scopeType: "tenant", ...injected }).success,
      ).toBe(false);
    }
    expect(
      onboardingSessionCreateSchema.safeParse({
        scopeType: "tenant",
        scopeId: "33333333-3333-4333-8333-333333333333",
      }).success,
    ).toBe(false);
    expect(onboardingSessionCreateSchema.safeParse({ scopeType: "business" }).success).toBe(false);
  });

  it("submit requires expectedRevision integer>=1; strict", () => {
    expect(onboardingSubmitSchema.safeParse({ expectedRevision: 1 }).success).toBe(true);
    expect(onboardingSubmitSchema.safeParse({ expectedRevision: "3" }).success).toBe(true);
    expect(onboardingSubmitSchema.safeParse({ expectedRevision: 0 }).success).toBe(false);
    expect(
      onboardingSubmitSchema.safeParse({ expectedRevision: 1, status: "approved" }).success,
    ).toBe(false);
  });

  it("source strict; no submitted_by/submitted_at/tenant injection", () => {
    expect(onboardingSourceCreateSchema.safeParse({ sourceType: "owner" }).success).toBe(true);
    expect(
      onboardingSourceCreateSchema.safeParse({ sourceType: "owner", submittedBy: "x" }).success,
    ).toBe(false);
    expect(
      onboardingSourceCreateSchema.safeParse({ sourceType: "owner", submittedAt: "x" }).success,
    ).toBe(false);
    expect(
      onboardingSourceCreateSchema.safeParse({ sourceType: "owner", sourceStatus: "verified" })
        .success,
    ).toBe(false);
    expect(onboardingSourceCreateSchema.safeParse({ sourceType: "" }).success).toBe(false);
  });

  it("reference: canonical type; resolved needs id; unresolved no id; no canonical create", () => {
    expect(
      onboardingReferenceCreateSchema.safeParse({
        referenceType: "location",
        referenceId: "33333333-3333-4333-8333-333333333333",
      }).success,
    ).toBe(true);
    expect(
      onboardingReferenceCreateSchema.safeParse({
        referenceType: "location",
        referenceState: "unresolved",
        unresolvedDetail: "x",
      }).success,
    ).toBe(true);
    expect(onboardingReferenceCreateSchema.safeParse({ referenceType: "location" }).success).toBe(
      false,
    );
    expect(
      onboardingReferenceCreateSchema.safeParse({
        referenceType: "location",
        referenceState: "unresolved",
        referenceId: "33333333-3333-4333-8333-333333333333",
      }).success,
    ).toBe(false);
    expect(
      onboardingReferenceCreateSchema.safeParse({
        referenceType: "unknown_thing",
        referenceId: "33333333-3333-4333-8333-333333333333",
      }).success,
    ).toBe(false);
    expect(
      onboardingReferenceCreateSchema.safeParse({
        referenceType: "location",
        referenceId: "33333333-3333-4333-8333-333333333333",
        create: true,
      }).success,
    ).toBe(false);
  });

  it("review strict; decision set; reason for reject/clarification; no reviewer injection; no approval/activation", () => {
    expect(
      onboardingReviewCreateSchema.safeParse({
        revisionId: "44444444-4444-4444-8444-444444444444",
        decision: "approve",
      }).success,
    ).toBe(true);
    expect(
      onboardingReviewCreateSchema.safeParse({
        revisionId: "44444444-4444-4444-8444-444444444444",
        decision: "reject",
        reason: "x",
      }).success,
    ).toBe(true);
    expect(
      onboardingReviewCreateSchema.safeParse({
        revisionId: "44444444-4444-4444-8444-444444444444",
        decision: "reject",
      }).success,
    ).toBe(false);
    expect(
      onboardingReviewCreateSchema.safeParse({
        revisionId: "44444444-4444-4444-8444-444444444444",
        decision: "approved",
      }).success,
    ).toBe(false);
    expect(
      onboardingReviewCreateSchema.safeParse({
        revisionId: "44444444-4444-4444-8444-444444444444",
        decision: "approve",
        reviewer: "x",
      }).success,
    ).toBe(false);
    expect(
      onboardingReviewCreateSchema.safeParse({
        revisionId: "44444444-4444-4444-8444-444444444444",
        decision: "approve",
        activate: true,
      }).success,
    ).toBe(false);
  });
});

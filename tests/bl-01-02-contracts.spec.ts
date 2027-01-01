import {
  businessProfileUpdateSchema,
  legalEntityProfileUpdateSchema,
  organisationNodeNameUpdateSchema,
  tenantProfileUpdateSchema,
} from "../packages/validation/src/core-api";
import { assessOnboardingDraft } from "../apps/web/src/lib/onboarding-draft-readiness";
import {
  canActivateOnboardingSession,
  canInitiateBusinessActivationAtTenant,
  canManageOrganisationProfileAtScope,
  hasInitiateBusinessActivationAtTenant,
} from "../apps/web/src/lib/onboarding-permissions";
import { canAccessPath } from "../apps/web/src/lib/nav-access";
import type { EffectivePermission } from "../apps/web/src/lib/organisation.server";

function perm(
  code: string,
  scope_type = "tenant",
  scope_id: string | null = null,
): EffectivePermission {
  return { code, scope_type, scope_id, source: "test" };
}

describe("BL-01 & BL-02 contracts (validation, permissions, onboarding readiness)", () => {
  describe("BL-01 onboarding draft readiness & activities", () => {
    it("blocks activation when no business activities are selected", () => {
      const readiness = assessOnboardingDraft({
        business: { legalName: "Acme Ltd" },
        proposedLocation: { name: "HQ" },
        activation: { bootstrapAdminUserAccountId: "00000000-0000-4000-8000-000000000001" },
      });
      expect(readiness.canSubmitForReview).toBe(true);
      expect(readiness.canActivate).toBe(false);
      expect(readiness.missingForActivate.some((m) => m.includes("Activities"))).toBe(true);
    });

    it("accepts existingLegalEntityId without duplicating legalName when activities are chosen", () => {
      const readiness = assessOnboardingDraft({
        business: { existingLegalEntityId: "00000000-0000-4000-8000-000000000099" },
        proposedLocation: { name: "Site 2" },
        activation: {
          bootstrapAdminUserAccountId: "00000000-0000-4000-8000-000000000001",
          industryModules: ["construction"],
        },
      });
      expect(readiness.canSubmitForReview).toBe(true);
      expect(readiness.canActivate).toBe(true);
    });
  });

  describe("BL-01 Model A initiating owner permission alignment", () => {
    const initiatorId = "10000000-0000-4000-8000-000000000001";
    const otherUserId = "10000000-0000-4000-8000-000000000002";

    it("allows tenant access.manage_grants to activate without activation link", () => {
      expect(
        canActivateOnboardingSession([perm("access.manage_grants")], {
          ownUserAccountId: initiatorId,
          linkedActivation: null,
        }),
      ).toBe(true);
    });

    it("Option A (BL01-PROD-001): authorises tenant-root access.manage_grants for /businesses/add and activation initiation, denying business-scoped grants", () => {
      const tenantAdminPerms = [perm("access.manage_grants", "tenant", null)];
      const bizAdminPerms = [perm("access.manage_grants", "business", "00000000-0000-4000-8000-000000000077")];
      const memberPerms = [perm("workflow.read", "tenant", null)];

      expect(canInitiateBusinessActivationAtTenant(tenantAdminPerms)).toBe(true);
      expect(canAccessPath("/businesses/add", tenantAdminPerms, true)).toBe(true);

      expect(canInitiateBusinessActivationAtTenant(bizAdminPerms)).toBe(false);
      expect(canAccessPath("/businesses/add", bizAdminPerms, true)).toBe(false);

      expect(canInitiateBusinessActivationAtTenant(memberPerms)).toBe(false);
      expect(canAccessPath("/businesses/add", memberPerms, true)).toBe(false);
    });

    it("allows confirmed Model A initiator holding shared.initiate_business_activation to activate", () => {
      const perms = [perm("shared.initiate_business_activation")];
      expect(hasInitiateBusinessActivationAtTenant(perms)).toBe(true);
      expect(canAccessPath("/onboarding/new", perms, true)).toBe(true);
      expect(
        canActivateOnboardingSession(perms, {
          ownUserAccountId: initiatorId,
          linkedActivation: {
            id: "req-1",
            arrangement: "model_a",
            status: "awaiting_review",
            initiator_user_account_id: initiatorId,
            owner_confirmed_at: "2027-01-01T10:00:00Z",
            provisioned_tenant_id: null,
          },
        }),
      ).toBe(true);
    });

    it("blocks unconfirmed Model A initiator or a different user without access.manage_grants", () => {
      const perms = [perm("shared.initiate_business_activation")];
      expect(
        canActivateOnboardingSession(perms, {
          ownUserAccountId: initiatorId,
          linkedActivation: {
            id: "req-1",
            arrangement: "model_a",
            status: "draft",
            initiator_user_account_id: initiatorId,
            owner_confirmed_at: null,
            provisioned_tenant_id: null,
          },
        }),
      ).toBe(false);
      expect(
        canActivateOnboardingSession(perms, {
          ownUserAccountId: otherUserId,
          linkedActivation: {
            id: "req-1",
            arrangement: "model_a",
            status: "awaiting_review",
            initiator_user_account_id: initiatorId,
            owner_confirmed_at: "2027-01-01T10:00:00Z",
            provisioned_tenant_id: null,
          },
        }),
      ).toBe(false);
    });
  });

  describe("BL-02 D-3 scoped profile permission helpers", () => {
    const bizA = "20000000-0000-4000-8000-0000000000a1";
    const bizB = "20000000-0000-4000-8000-0000000000b1";
    const le1 = "20000000-0000-4000-8000-000000000010";
    const branchA = "20000000-0000-4000-8000-0000000000a3";

    it("restricts business-scoped admin to own business and child nodes only", () => {
      const bizAAdmin = [perm("access.manage_grants", "business", bizA)];
      expect(canManageOrganisationProfileAtScope(bizAAdmin, "tenant", null)).toBe(false);
      expect(canManageOrganisationProfileAtScope(bizAAdmin, "legal_entity", le1)).toBe(false);
      expect(canManageOrganisationProfileAtScope(bizAAdmin, "business", bizA)).toBe(true);
      expect(canManageOrganisationProfileAtScope(bizAAdmin, "business", bizB)).toBe(false);
      expect(canManageOrganisationProfileAtScope(bizAAdmin, "branch", branchA, bizA)).toBe(true);
      expect(canManageOrganisationProfileAtScope(bizAAdmin, "branch", branchA, bizB)).toBe(false);
    });

    it("recognises shared.manage_organisation under D-3 at exact scope", () => {
      const orgAdmin = [perm("shared.manage_organisation", "tenant", null)];
      expect(canManageOrganisationProfileAtScope(orgAdmin, "tenant", null)).toBe(true);
      expect(canManageOrganisationProfileAtScope(orgAdmin, "legal_entity", le1)).toBe(true);
      expect(canManageOrganisationProfileAtScope(orgAdmin, "business", bizB)).toBe(true);
      expect(canAccessPath("/management/organisation", orgAdmin, true)).toBe(true);
    });
  });

  describe("BL-02 Zod profile PATCH schemas", () => {
    it("rejects empty payloads and immutable/unsupported fields", () => {
      expect(tenantProfileUpdateSchema.safeParse({}).success).toBe(false);
      expect(
        tenantProfileUpdateSchema.safeParse({ legalName: "X", status: "suspended" }).success,
      ).toBe(false);
      expect(
        tenantProfileUpdateSchema.safeParse({ displayTimeZone: "Invalid/Zone" }).success,
      ).toBe(false);
      expect(
        legalEntityProfileUpdateSchema.safeParse({ name: "Co", tenantId: "abc" }).success,
      ).toBe(false);
      expect(
        businessProfileUpdateSchema.safeParse({ name: "Biz", legalEntityId: "abc" }).success,
      ).toBe(false);
      expect(
        businessProfileUpdateSchema.safeParse({ name: "Biz", industry: "food_and_beverage" })
          .success,
      ).toBe(false);
      expect(
        businessProfileUpdateSchema.safeParse({ contactEmail: "not-an-email" }).success,
      ).toBe(false);
      expect(organisationNodeNameUpdateSchema.safeParse({ name: "   " }).success).toBe(false);
    });

    it("accepts partial updates and normalises blank optional fields to null", () => {
      const tenantParsed = tenantProfileUpdateSchema.parse({
        legalName: "  New Group Holdings  ",
        displayTimeZone: "Europe/London",
      });
      expect(tenantParsed).toEqual({
        legalName: "New Group Holdings",
        displayTimeZone: "Europe/London",
      });

      const leParsed = legalEntityProfileUpdateSchema.parse({
        registrationNumber: "",
        jurisdiction: "Nigeria",
      });
      expect(leParsed).toEqual({ registrationNumber: null, jurisdiction: "Nigeria" });

      const bizParsed = businessProfileUpdateSchema.parse({
        contactEmail: "ops@example.com",
        profileSummary: "  Internal summary  ",
      });
      expect(bizParsed).toEqual({
        contactEmail: "ops@example.com",
        profileSummary: "Internal summary",
      });
    });
  });
});

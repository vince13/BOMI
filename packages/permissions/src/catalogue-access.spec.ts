import { cataloguePermissionAllowed, type CataloguePermissionGrant } from "./catalogue-access";

const actor = "11111111-1111-4111-8111-111111111111";
const business = "c2222222-2222-4222-8222-222222222222";
const location = "c5555555-5555-4555-8555-555555555555";

function grant(
  permissionCode: CataloguePermissionGrant["permissionCode"],
  scopeType: CataloguePermissionGrant["scopeType"] = "business",
  scopeId: string | null = business,
): CataloguePermissionGrant {
  return { actorUserAccountId: actor, permissionCode, scopeType, scopeId, status: "active" };
}

describe("catalogue permission access", () => {
  it("allows the named permission at the named node only", () => {
    const grants = [grant("evidence.capture")];
    expect(
      cataloguePermissionAllowed(grants, {
        actorUserAccountId: actor,
        permissionCode: "evidence.capture",
        scopeType: "business",
        scopeId: business,
      }),
    ).toBe(true);
    expect(
      cataloguePermissionAllowed(grants, {
        actorUserAccountId: actor,
        permissionCode: "evidence.read",
        scopeType: "business",
        scopeId: business,
      }),
    ).toBe(false);
    expect(
      cataloguePermissionAllowed(grants, {
        actorUserAccountId: actor,
        permissionCode: "evidence.capture",
        scopeType: "location",
        scopeId: location,
      }),
    ).toBe(false);
  });

  it("keeps audit read at the tenant and ignores a revoked grant", () => {
    expect(
      cataloguePermissionAllowed([grant("audit.read", "tenant", null)], {
        actorUserAccountId: actor,
        permissionCode: "audit.read",
        scopeType: "tenant",
        scopeId: null,
      }),
    ).toBe(true);
    expect(
      cataloguePermissionAllowed([{ ...grant("evidence.annotate"), status: "revoked" }], {
        actorUserAccountId: actor,
        permissionCode: "evidence.annotate",
        scopeType: "business",
        scopeId: business,
      }),
    ).toBe(false);
  });
});

import { buildScopedRequestFields, isApiFormSubmitDisabled } from "./api-form-scope";

describe("api-form-scope (onboarding create)", () => {
  it("tenant-wide create omits scopeId per onboardingSessionCreateSchema", () => {
    const r = buildScopedRequestFields(true, "tenant", "", true);
    expect(r).toEqual({ ok: true, fields: { scopeType: "tenant" } });
  });

  it("rejects tenant-wide when allowTenantScope is false", () => {
    const r = buildScopedRequestFields(true, "tenant", "", false);
    expect(r.ok).toBe(false);
  });

  it("business scope requires scopeId", () => {
    expect(buildScopedRequestFields(true, "business", "", true).ok).toBe(false);
    expect(
      buildScopedRequestFields(
        true,
        "business",
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab",
        true,
      ),
    ).toEqual({
      ok: true,
      fields: {
        scopeType: "business",
        scopeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab",
      },
    });
  });

  it("submit disabled when no nodes unless tenant-wide allowed", () => {
    expect(
      isApiFormSubmitDisabled({
        loading: false,
        scope: true,
        scopeType: "tenant",
        scopeId: "",
        nodeCount: 0,
        allowTenantScope: true,
      }),
    ).toBe(false);
    expect(
      isApiFormSubmitDisabled({
        loading: false,
        scope: true,
        scopeType: "business",
        scopeId: "",
        nodeCount: 0,
        allowTenantScope: false,
      }),
    ).toBe(true);
  });
});
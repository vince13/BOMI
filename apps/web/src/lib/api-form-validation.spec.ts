import {
  computeApiFormCanSubmit,
  isDuplicateScopedName,
} from "./api-form-validation";
import type { Field } from "../components/ApiForm";

describe("api-form-validation", () => {
  it("blocks duplicate scoped names", () => {
    expect(
      isDuplicateScopedName("Bakery", "business", "node-1", [
        { value: "bakery", scopeType: "business", scopeId: "node-1" },
      ]),
    ).toBe(true);
    expect(
      isDuplicateScopedName("Bakery", "business", "node-2", [
        { value: "bakery", scopeType: "business", scopeId: "node-1" },
      ]),
    ).toBe(false);
  });

  it("requires required fields before submit", () => {
    const fields: Field[] = [{ name: "name", label: "Name", required: true, type: "text" }];
    expect(
      computeApiFormCanSubmit({
        loading: false,
        scope: true,
        scopeType: "business",
        scopeId: "node-1",
        nodeCount: 1,
        allowTenantScope: false,
        fields,
        fieldValues: { name: "" },
      }),
    ).toBe(false);
    expect(
      computeApiFormCanSubmit({
        loading: false,
        scope: true,
        scopeType: "business",
        scopeId: "node-1",
        nodeCount: 1,
        allowTenantScope: false,
        fields,
        fieldValues: { name: "Bakery" },
      }),
    ).toBe(true);
  });
});
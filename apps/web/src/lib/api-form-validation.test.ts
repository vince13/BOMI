import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeApiFormCanSubmit,
  isDuplicateScopedName,
} from "./api-form-validation";
import type { Field } from "../components/ApiForm";

describe("api-form-validation", () => {
  it("blocks duplicate scoped names", () => {
    assert.equal(
      isDuplicateScopedName("Bakery", "business", "node-1", [
        { value: "bakery", scopeType: "business", scopeId: "node-1" },
      ]),
      true,
    );
    assert.equal(
      isDuplicateScopedName("Bakery", "business", "node-2", [
        { value: "bakery", scopeType: "business", scopeId: "node-1" },
      ]),
      false,
    );
  });

  it("requires required fields before submit", () => {
    const fields: Field[] = [{ name: "name", label: "Name", required: true, type: "text" }];
    assert.equal(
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
      false,
    );
    assert.equal(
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
      true,
    );
  });
});
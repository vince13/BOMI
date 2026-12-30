import {
  operationalListQuerySchema,
  purchaseOrderLinesQuerySchema,
} from "../src/api/operational-list-query";

const scope = {
  scopeType: "business" as const,
  scopeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab",
};

describe("purchaseOrderLinesQuerySchema", () => {
  it("accepts list query without purchaseOrderId", () => {
    expect(operationalListQuerySchema.parse({ ...scope })).toEqual({
      ...scope,
      limit: 100,
      offset: 0,
    });
    expect(purchaseOrderLinesQuerySchema.parse({ ...scope })).toEqual({
      ...scope,
      limit: 100,
      offset: 0,
    });
  });

  it("accepts purchaseOrderId together with scope (strict merge regression)", () => {
    const poId = "b8829d01-9d1a-4410-891e-af4b0a5eac12";
    expect(purchaseOrderLinesQuerySchema.parse({ ...scope, purchaseOrderId: poId })).toEqual({
      ...scope,
      purchaseOrderId: poId,
      limit: 100,
      offset: 0,
    });
  });

  it("rejects unknown query keys", () => {
    expect(() =>
      purchaseOrderLinesQuerySchema.parse({ ...scope, purchaseOrderId: undefined, extra: "x" }),
    ).toThrow();
  });
});
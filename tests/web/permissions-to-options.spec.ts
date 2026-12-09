import { permissionsToOptions } from "../../apps/web/src/lib/entity-options";

describe("permissionsToOptions", () => {
  it("uses permission code as label", () => {
    expect(
      permissionsToOptions([{ id: "11111111-1111-4111-8111-111111111111", code: "workflow.approve" }]),
    ).toEqual([{ id: "11111111-1111-4111-8111-111111111111", label: "workflow.approve" }]);
  });
});
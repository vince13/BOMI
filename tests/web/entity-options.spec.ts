import { legalEntitiesToOptions } from "../../apps/web/src/lib/entity-options";

describe("legalEntitiesToOptions", () => {
  it("labels by legal_name", () => {
    const options = legalEntitiesToOptions([
      { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", legal_name: "Assurance Legal Ltd" },
    ]);
    expect(options).toEqual([
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        label: "Assurance Legal Ltd",
        detail: undefined,
      },
    ]);
  });
});
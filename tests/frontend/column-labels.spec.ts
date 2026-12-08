import { columnLabel } from "../../apps/web/src/lib/column-labels";

describe("columnLabel", () => {
  it("maps known database columns to readable labels", () => {
    expect(columnLabel("actor_user_account_id")).toBe("Actor");
    expect(columnLabel("legal_name")).toBe("Legal name");
  });

  it("title-cases unknown snake_case keys", () => {
    expect(columnLabel("foo_bar")).toBe("Foo Bar");
  });
});
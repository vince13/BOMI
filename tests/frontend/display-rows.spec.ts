import { enrichRowLabels, labelMap } from "../../apps/web/src/lib/display-rows";

describe("display-rows", () => {
  it("maps foreign keys to labels for tables", () => {
    const accounts = [{ id: "a1", name: "Cash" }];
    const lookup = labelMap(accounts);
    const rows = enrichRowLabels([{ account_id: "a1" }], [
      { sourceKey: "account_id", targetKey: "account_label", lookup },
    ]);
    expect(rows[0]?.account_label).toBe("Cash");
  });
});
import { execFileSync } from "node:child_process";
import path from "node:path";

describe("BOMI-IMPL-017 WP04 onboarding regression validation", () => {
  it("passes WP04 structural checks without database execution", () => {
    const root = path.resolve(__dirname, "..");
    const output = execFileSync(
      process.execPath,
      [path.join(root, "scripts/database/validate-onboarding-wp04.mjs")],
      { cwd: root, encoding: "utf8" },
    );
    expect(output).toContain("PASS");
    expect(output).toContain("no SQL executed");
  });
});

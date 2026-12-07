import { execFileSync } from "node:child_process";
import path from "node:path";

describe("BOMI-IMPL-017 WP01 proposed migration + RLS structural validation", () => {
  it("passes structural validation without executing SQL or contacting a database", () => {
    const root = path.resolve(__dirname, "..");
    const output = execFileSync(
      process.execPath,
      [path.join(root, "scripts/database/validate-onboarding-wp01.mjs")],
      { cwd: root, encoding: "utf8" },
    );
    expect(output).toContain("PASS");
    expect(output).toContain("no SQL executed");
  });
});

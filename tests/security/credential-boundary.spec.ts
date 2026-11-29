import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const banned = ["R2_SECRET_ACCESS_KEY", "SUPABASE_SERVICE_ROLE", "service_role", "AKIA"];

function filesUnder(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const fullPath = path.join(directory, entry);
    if (statSync(fullPath).isDirectory()) {
      return filesUnder(fullPath);
    }
    return [fullPath];
  });
}

describe("web credential boundary", () => {
  it("does not place server secrets in the frontend source", () => {
    const root = path.resolve(__dirname, "../../apps/web/src");
    const offenders = filesUnder(root).flatMap((file) => {
      const text = readFileSync(file, "utf8");
      return banned
        .filter((needle) => text.includes(needle))
        .map((needle) => `${file} contains ${needle}`);
    });
    expect(offenders).toEqual([]);
  });
});

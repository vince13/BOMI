import { readFileSync } from "node:fs";
import path from "node:path";

describe("BOMI-IMPL-017 WP04 OpenAPI/Zod controller wiring", () => {
  it("uses @bomi/validation schemas for every ZodValidationPipe body parameter", () => {
    const root = path.resolve(__dirname, "..");
    const controller = readFileSync(
      path.join(root, "apps/server/src/api/onboarding.controller.ts"),
      "utf8",
    );
    const validationIndex = readFileSync(
      path.join(root, "packages/validation/src/onboarding.ts"),
      "utf8",
    );

    expect(controller).toContain('@ApiTags("onboarding")');
    expect(controller).toContain('from "@bomi/validation"');
    expect(controller).not.toMatch(/z\.object\s*\(/);

    const pipeSchemas = [...controller.matchAll(/ZodValidationPipe\((\w+)\)/g)].map((m) => m[1]);
    expect(pipeSchemas.length).toBeGreaterThanOrEqual(10);

    const unique = [...new Set(pipeSchemas)];
    for (const name of unique) {
      expect(validationIndex).toMatch(new RegExp(`export const ${name}`));
    }
  });
});

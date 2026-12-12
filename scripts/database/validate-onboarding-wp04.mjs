// BOMI-IMPL-017 WP04 structural + integration regression validation (files only).
// No SQL execution. No database connection. No shared/live. Verifies WP01–WP03 artefacts cohere.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const failures = [];
function check(cond, msg) {
  if (!cond) failures.push(msg);
}
function read(rel) {
  return readFileSync(path.join(root, rel), "utf8");
}
function fileExists(rel) {
  return existsSync(path.join(root, rel));
}

const wp03Routes = [
  "apps/web/src/app/(app)/onboarding/page.tsx",
  "apps/web/src/app/(app)/onboarding/new/page.tsx",
  "apps/web/src/app/(app)/onboarding/[id]/page.tsx",
  "apps/web/src/app/(app)/onboarding/[id]/business/page.tsx",
  "apps/web/src/app/(app)/onboarding/[id]/locations/page.tsx",
  "apps/web/src/app/(app)/onboarding/[id]/review/page.tsx",
];
for (const r of wp03Routes) check(fileExists(r), `missing WP03 route ${r}`);

const proxy = read("apps/web/src/app/api/bomi/[...path]/route.ts");
check(proxy.includes('"onboarding"'), "proxy missing onboarding root");
check(
  /root === "onboarding" && path\.length >= 2/.test(proxy),
  "proxy missing onboarding PATCH allow",
);

const shell = read("apps/web/src/components/AppShell.tsx");
check(shell.includes('"/onboarding"'), "AppShell missing onboarding nav");

const validation = read("packages/validation/src/onboarding.ts");
check(validation.includes(".strict()"), "onboarding zod schemas must use .strict()");
check(
  !/onboarding\.(approve|submit|read|manage)/.test(validation),
  "no invented onboarding.* permission in validation",
);

const controller = read("apps/server/src/api/onboarding.controller.ts");
// IMPL-018 added explicit, permission-gated activation. Draft/submit paths must stay non-activating.
check(
  !/@Post\(['"]canonical/i.test(controller),
  "no canonical POST in onboarding API (canonical writes go through activation only)",
);
check(
  !/status\s*=\s*'activated'|status:\s*"activated"/.test(controller),
  "activation status must not be set directly by the controller",
);
check(
  controller.includes('@Post(":id/activate")'),
  "IMPL-018 activation route must be explicit and separate",
);
check(
  controller.includes("activateOnboardingSession("),
  "activation route must delegate to the activation service",
);
const activation = read("apps/server/src/modules/onboarding/application/onboarding-activation.ts");
check(
  activation.includes('permissionCode: "access.manage_grants"') &&
    activation.includes('scopeType: "tenant"'),
  "activation must require access.manage_grants at tenant scope",
);
check(
  activation.includes("onboarding_activation_outcomes"),
  "activation must be idempotent via onboarding_activation_outcomes",
);
check(controller.includes("workflow"), "onboarding controller must remain workflow-integrated");
check(controller.includes('@ApiTags("onboarding")'), "onboarding controller missing Swagger tag");
check(
  controller.includes('from "@bomi/validation"'),
  "onboarding controller must import Zod schemas from @bomi/validation",
);
const pipeSchemas = [...controller.matchAll(/ZodValidationPipe\((\w+)\)/g)].map((m) => m[1]);
check(pipeSchemas.length >= 10, "onboarding controller must wire ZodValidationPipe on bodies");
const validationSrc = read("packages/validation/src/onboarding.ts");
for (const name of new Set(pipeSchemas)) {
  check(
    new RegExp(`export const ${name}`).test(validationSrc),
    `missing validation export ${name}`,
  );
}
check(
  !/z\.object\s*\(/.test(controller),
  "onboarding controller must not define inline z.object schemas",
);

const service = read("apps/server/src/modules/onboarding/application/onboarding.ts");
check(
  !/INSERT INTO (organisations|legal_entities|locations|businesses)/i.test(service),
  "service must not insert canonical org/location",
);
check(service.includes("rethrowOnboarding"), "service maps DB errors safely");
check(
  !/status\s*=\s*'activated'|INSERT INTO (organisations|legal_entities|businesses|brands|branches)/i.test(
    service,
  ),
  "ordinary onboarding service must not activate or create canonical records",
);

const m16 = read("database/migrations/0016_onboarding_wp02_enforcement.sql");
check(m16.includes("ALTER COLUMN scope_id DROP NOT NULL"), "0016 tenant scope_id fix present");
check(m16.includes("workflow.submit"), "0016 enforces workflow.submit");
check(m16.includes("workflow.approve"), "0016 enforces workflow.approve");
check(!/onboarding\.(approve|submit)/.test(m16), "no onboarding.* permission in 0016");

const structuralTests = [
  "tests/onboarding-wp01-structural.spec.ts",
  "tests/onboarding-wp04-regression.spec.ts",
  "apps/web/tests/onboarding-pwa.spec.ts",
  "scripts/database/onboarding-wp01-disposable-test.mjs",
  "scripts/database/onboarding-wp02-tenant-reviewer-disposable-test.mjs",
  "scripts/database/run-onboarding-wp04-verification.mjs",
  "scripts/database/onboarding-wp04-disposable-gaps.mjs",
  "tests/onboarding-wp04-openapi-zod.spec.ts",
];
for (const f of structuralTests) check(fileExists(f), `missing WP04 artefact ${f}`);

if (failures.length) {
  console.error("FAIL");
  for (const f of failures) console.error(" - " + f);
  process.exit(1);
}
console.log("PASS: WP04 structural validation (no SQL executed, no database contacted)");

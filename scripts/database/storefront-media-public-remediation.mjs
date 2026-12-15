// Owner-controlled legacy public-media remediation procedure.
// Dry-run is the default. Apply requires explicit HOSTED_EXECUTION_APPROVED=1 and
// --confirm-public-bucket matching COMMERCE_PUBLIC_MEDIA_BUCKET.
// Build the server first: pnpm --filter @bomi/server build
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "./load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const compiled = path.join(root, "apps/server/dist/cli/media-remediation-cli.js");
if (!existsSync(compiled)) {
  console.error(
    "Compiled server CLI not found. Run `pnpm --filter @bomi/server build` before this script.",
  );
  process.exit(2);
}
const require = createRequire(import.meta.url);
const { runMediaRemediationCli } = require(compiled);
const code = await runMediaRemediationCli(process.argv.slice(2), process.env);
process.exitCode = code;

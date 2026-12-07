// BOMI-IMPL-017 WP04 local verification orchestrator. Disposable Docker DB only. No shared/live. No Git.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const node = process.execPath;

function runOnce(label, rel, { optional = false } = {}) {
  const file = path.join(root, rel);
  process.stdout.write(`\n== ${label} ==\n`);
  try {
    const out = execFileSync(node, [file], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 10 * 1024 * 1024,
    });
    process.stdout.write(out);
    if (
      /DISPOSABLE LOCAL: PASS/.test(out) ||
      /tenant-reviewer disposable matrix PASS/.test(out) ||
      /WP04 DISPOSABLE GAPS: PASS/.test(out)
    ) {
      return { label, ok: true };
    }
    if (
      /NOT-ACCEPTANCE-READY/.test(out) ||
      /DISPOSABLE LOCAL: \d+ FAIL/.test(out) ||
      /WP04 DISPOSABLE GAPS: \d+ FAIL/.test(out)
    ) {
      return { label, ok: false, detail: "reported FAIL" };
    }
    return { label, ok: true };
  } catch (e) {
    const msg = (e.stdout || "") + (e.stderr || "") + (e.message || "");
    process.stdout.write(msg);
    if (optional) return { label, ok: true, skipped: true, detail: "optional step failed" };
    return { label, ok: false, detail: msg.slice(0, 200) };
  }
}

function run(label, rel, opts = {}) {
  const retries = opts.retries ?? 0;
  let last = runOnce(label, rel, opts);
  for (let i = 0; i < retries && !last.ok; i++) {
    process.stdout.write(`\n== ${label} (retry ${i + 1}) ==\n`);
    last = runOnce(label, rel, opts);
  }
  return last;
}

const results = [
  run("WP01 structural validate", "scripts/database/validate-onboarding-wp01.mjs"),
  run("WP04 structural validate", "scripts/database/validate-onboarding-wp04.mjs"),
  run("WP01 disposable DB", "scripts/database/onboarding-wp01-disposable-test.mjs", { retries: 2 }),
  run(
    "WP02 tenant-reviewer disposable DB",
    "scripts/database/onboarding-wp02-tenant-reviewer-disposable-test.mjs",
    {
      retries: 1,
    },
  ),
  run("WP04 disposable gap closure", "scripts/database/onboarding-wp04-disposable-gaps.mjs", {
    retries: 2,
  }),
];

const failed = results.filter((r) => !r.ok);
console.log("\n== WP04 orchestrator summary ==");
for (const r of results) {
  console.log(`${r.ok ? "PASS" : "FAIL"} ${r.label}${r.skipped ? " (optional)" : ""}`);
}
if (failed.length) {
  console.log(`\nWP04 VERIFICATION: NOT COMPLETE (${failed.length} failed)`);
  process.exit(1);
}
console.log("\nWP04 DISPOSABLE DB VERIFICATION: PASS (local only; not hosted)");
process.exit(0);

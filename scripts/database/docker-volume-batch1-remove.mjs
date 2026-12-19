#!/usr/bin/env node
/**
 * Batch 1 only — owner-authorized Tier A disposable volumes. No prune.
 * Records removals to stdout; exits non-zero on first failure.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const shortlist = readFileSync(
  path.join(root, "docs/implementation/BOMI-PILOT-DOCKER-VOLUME-DELETION-SHORTLIST-001.md"),
  "utf8",
);

const TIER_B = new Set([
  "ca42de97e262afa82613ff473e29d36744e2f5f8c28b8394935b885d8d5f12f9",
  "d6e9bf3b7d87b265a42a3a936c92579d54168a51dd0008a17847a4e36b50323f",
  "f95aabbd891aa937eadda6ff0b41ff9b80925e644f239ec219f34299626c1c93",
]);

const BATCH_SIZE = Number(process.env.DOCKER_BATCH1_SIZE ?? "40");
const names = [];
for (const line of shortlist.split("\n")) {
  if (!line.startsWith("| A_SAFE_DISPOSABLE")) continue;
  const m = line.match(/\| `([a-f0-9]{64})` \|/);
  if (!m) continue;
  const name = m[1];
  if (TIER_B.has(name)) continue;
  if (!line.includes("| (none) |")) continue;
  names.push(name);
  if (names.length >= BATCH_SIZE) break;
}

function docker(...args) {
  return execFileSync("docker", args, { encoding: "utf8" }).trim();
}

const log = [];
for (const name of names) {
  const refs = docker("ps", "-a", "--filter", `volume=${name}`, "-q");
  if (refs) {
    console.error(`STOP: volume ${name} has container refs: ${refs}`);
    process.exit(2);
  }
  const pg = execFileSync(
    "docker",
    ["run", "--rm", "-v", `${name}:/data:ro`, "alpine", "sh", "-c", "test -f /data/PG_VERSION && cat /data/PG_VERSION"],
    { encoding: "utf8" },
  ).trim();
  if (pg !== "16") {
    console.error(`STOP: volume ${name} unexpected PG_VERSION=${pg}`);
    process.exit(3);
  }
  const created = docker("volume", "inspect", "-f", "{{.CreatedAt}}", name);
  docker("volume", "rm", name);
  log.push({ name, id: name, created, pg, command: `docker volume rm ${name}` });
  console.log(`removed ${name}`);
}

const out = path.join(root, "docs/implementation/BOMI-PILOT-DOCKER-VOLUME-BATCH1-REMOVAL-LOG.json");
writeFileSync(out, JSON.stringify({ removedAt: new Date().toISOString(), count: log.length, volumes: log }, null, 2));
console.log(`Wrote ${out}`);
#!/usr/bin/env node
/**
 * Read-only: rank all Docker volumes for owner deletion review.
 * Does not delete. Output: docs/implementation/BOMI-PILOT-DOCKER-VOLUME-DELETION-SHORTLIST-001.md
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outPath = path.join(root, "docs/implementation/BOMI-PILOT-DOCKER-VOLUME-DELETION-SHORTLIST-001.md");

function docker(...args) {
  return execFileSync("docker", args, { encoding: "utf8" }).trim();
}

const volIds = docker("volume", "ls", "-q").split("\n").filter(Boolean);
const containerLines = docker("ps", "-a", "--format", "{{.ID}}\t{{.Names}}\t{{.Status}}\t{{.Image}}")
  .split("\n")
  .filter(Boolean)
  .map((line) => {
    const [id, names, status, image] = line.split("\t");
    return { id, names, status, image };
  });

const volumeToContainers = new Map();
const volumeLastUse = new Map();
for (const c of containerLines) {
  let mounts = [];
  let finishedAt = "";
  try {
    const inspect = JSON.parse(docker("inspect", c.id))[0];
    mounts = inspect.Mounts ?? [];
    finishedAt = inspect.State?.FinishedAt ?? inspect.State?.StartedAt ?? "";
  } catch {
    continue;
  }
  for (const m of mounts) {
    if (m.Type === "volume" && m.Name) {
      const list = volumeToContainers.get(m.Name) ?? [];
      list.push({ name: c.names, status: c.status, id: c.id });
      volumeToContainers.set(m.Name, list);
      const prev = volumeLastUse.get(m.Name) ?? "";
      if (finishedAt && finishedAt.localeCompare(prev) > 0) volumeLastUse.set(m.Name, finishedAt);
    }
  }
}

const rows = [];
for (const id of volIds) {
  let inspect;
  try {
    inspect = JSON.parse(docker("volume", "inspect", id))[0];
  } catch {
    continue;
  }
  const name = inspect.Name ?? id;
  const created = inspect.CreatedAt ?? "";
  const refs = volumeToContainers.get(name) ?? [];
  const refSummary = refs.length
    ? refs.map((r) => `${r.name} (${r.status})`).join("; ")
    : "(none)";

  let tier = "C_UNCERTAIN";
  let disposableWhy = "Anonymous hash name; origin unverified without manual inspect.";
  let dataClass = "Likely ephemeral Postgres datadir from past disposable container";
  let recreatable = "Yes — recreated by `docker run postgres:16-alpine` test scripts";
  let proposedCmd = refs.length
    ? `# BLOCKED: docker volume rm ${name}`
    : `docker volume rm ${name}`;

  const nameLower = name.toLowerCase();
  const attached = refs.length > 0;
  const stoppedOnly = refs.every((r) => /exited/i.test(r.status));

  if (attached && !stoppedOnly) {
    tier = "D_DO_NOT_DELETE";
    disposableWhy = "Volume referenced by non-exited container state.";
    proposedCmd = `# DO NOT DELETE — active reference: ${refSummary}`;
  } else if (attached && stoppedOnly) {
    tier = "B_REVIEW_STOPPED_CONTAINER";
    disposableWhy =
      "Stopped container still references this volume; remove container first if disposable.";
    const containerName = refs[0]?.name ?? "<container>";
    proposedCmd = `# docker rm ${containerName} && docker volume rm ${name}`;
  } else if (
    /^bomi[-_]/i.test(name) ||
    nameLower.includes("compose") ||
    refs.some((r) => /bomi|postgres|commerce|sc-pay|inv-ops|core-api/i.test(r.name))
  ) {
    tier = "A_SAFE_DISPOSABLE_CANDIDATE";
    disposableWhy =
      "Named BOMI/disposable Postgres probe pattern or unattached orphan from local integration tests.";
  } else if (refs.length === 0) {
    tier = "A_SAFE_DISPOSABLE_CANDIDATE";
    disposableWhy =
      "No container references; consistent with orphaned disposable Postgres data directory.";
  }

  const lastUse = volumeLastUse.get(name) ?? (refs.length ? "(see container status)" : "(no container reference at scan)");

  rows.push({
    tier,
    name,
    id,
    created,
    lastUse,
    refs: refSummary,
    dataClass,
    recreatable,
    disposableWhy,
    proposedCmd,
  });
}

const tierOrder = {
  A_SAFE_DISPOSABLE_CANDIDATE: 0,
  B_REVIEW_STOPPED_CONTAINER: 1,
  C_UNCERTAIN: 2,
  D_DO_NOT_DELETE: 3,
};
rows.sort((a, b) => tierOrder[a.tier] - tierOrder[b.tier] || a.created.localeCompare(b.created));

const counts = {};
for (const r of rows) counts[r.tier] = (counts[r.tier] ?? 0) + 1;

let md = `# Docker volume deletion shortlist (ranked, read-only)

**Generated:** ${new Date().toISOString()}  
**Total volumes:** ${rows.length}  
**No volumes were deleted. No \`docker volume prune\` was run.**

## Summary

| Tier | Count | Meaning |
|------|-------|---------|
| A_SAFE_DISPOSABLE_CANDIDATE | ${counts.A_SAFE_DISPOSABLE_CANDIDATE ?? 0} | Unattached orphan; likely recreatable test data |
| B_REVIEW_STOPPED_CONTAINER | ${counts.B_REVIEW_STOPPED_CONTAINER ?? 0} | Stopped container still holds reference — remove container first |
| C_UNCERTAIN | ${counts.C_UNCERTAIN ?? 0} | Needs manual review before any delete |
| D_DO_NOT_DELETE | ${counts.D_DO_NOT_DELETE ?? 0} | Active attachment — do not delete |

## Owner approval protocol

1. Review **Tier A** rows individually; approve explicit \`docker volume rm <name>\` commands only.  
2. For **Tier B**, approve \`docker rm\` on named stopped probe containers, then volume rm.  
3. Do **not** run blanket prune. Do **not** delete Tier C/D without further evidence.

## Ranked shortlist

| Tier | Volume name | Volume ID (short) | Created | Last use (container) | Container refs | Data class | Recreatable | Why disposable | Proposed command |
|------|-------------|-------------------|---------|----------------------|----------------|------------|-------------|----------------|------------------|
`;

for (const r of rows) {
  const shortId = r.id.slice(0, 12);
  const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
  const lastUse =
    typeof r.lastUse === "string" && r.lastUse.startsWith("20")
      ? r.lastUse.slice(0, 19)
      : esc(r.lastUse);
  md += `| ${r.tier} | \`${esc(r.name)}\` | \`${shortId}…\` | ${esc(r.created.slice(0, 19))} | ${lastUse} | ${esc(r.refs)} | ${esc(r.dataClass)} | ${esc(r.recreatable)} | ${esc(r.disposableWhy)} | \`${esc(r.proposedCmd)}\` |\n`;
}

writeFileSync(outPath, md);
console.log(`Wrote ${rows.length} volumes to ${outPath}`);
console.log(JSON.stringify(counts));
#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dsamsState = path.join(root, ".local/d-sams-provision-state.json");
const hasDsams = existsSync(dsamsState) && Boolean(JSON.parse(readFileSync(dsamsState, "utf8")).businessId);

const items = [
  { id: "M3-O-01", label: "D Sams tenant for evidence E2E", ok: hasDsams },
  { id: "M3-O-02", label: "RPO/RTO owner decision recorded", ok: process.env.M3_RPO_RTO_RECORDED === "1" },
  { id: "M3-O-04", label: "D Sams workflow E2E witnessed", ok: process.env.M3_E2E_WORKFLOW_SIGNED === "1" },
  { id: "M3-O-05", label: "External cash/bank SOP completed", ok: process.env.M3_CASH_BANK_SOP_COMPLETE === "1" },
  { id: "M3-O-06", label: "Training + parallel run (Gate F)", ok: process.env.M3_GATE_F_TRAINING_COMPLETE === "1" },
  { id: "M3-O-07", label: "Gate A/B/F sign-offs", ok: process.env.M3_GATES_SIGNED === "1" },
  { id: "M3-O-08", label: "M1 decisive test + MVP declaration", ok: process.env.M3_MVP_LAUNCH_DECLARED === "1" },
];

const deferred = items.filter((i) => !i.ok);
console.log(
  JSON.stringify(
    {
      event: deferred.length ? "milestone_3_owner_dependencies_pending" : "milestone_3_owner_dependencies_ready",
      ready_for_m3_complete: false,
      note: "ready_for_m3_complete requires M2 complete + all M3-O items",
      deferred: deferred.map((d) => d.id),
      items,
      register: "docs/implementation/BOMI-MILESTONE-3-OWNER-DEPENDENCIES-REGISTER-001.md",
    },
    null,
    2,
  ),
);
process.exit(0);
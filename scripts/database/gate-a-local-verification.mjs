#!/usr/bin/env node
/**
 * Gate A: local application proof against 127.0.0.1:54329/bomi.
 * Uses DATABASE_URL_APP, DATABASE_ADMIN_URL_LOCAL; never logs secrets.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { loadEnvLocal } from "./load-env-local.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
loadEnvLocal();

const probe = spawnSync("node", ["scripts/database/probe-local-app-database.mjs"], {
  cwd: root,
  env: process.env,
  encoding: "utf8",
});
const probeLine = (probe.stdout || "").trim().split("\n").pop();
let probeOk = probe.status === 0;
try {
  probeOk = probeOk && JSON.parse(probeLine).event === "gate_a_db_probe_ok";
} catch {
  probeOk = false;
}

const admin =
  process.env.DATABASE_ADMIN_URL_LOCAL?.trim() ??
  "postgresql://postgres:postgres@127.0.0.1:54329/bomi";
const jestEnv = {
  ...process.env,
  DATABASE_URL_APP: process.env.DATABASE_URL_APP,
  DATABASE_ADMIN_URL: admin,
  SUPABASE_JWT_SECRET:
    process.env.GATE_A_JWT_SECRET ?? "forms-slice4-disposable-secret",
  SUPABASE_JWT_ISSUER:
    process.env.GATE_A_JWT_ISSUER ?? "https://project-ref.supabase.co/auth/v1",
  SUPABASE_JWT_AUDIENCE: process.env.GATE_A_JWT_AUDIENCE ?? "authenticated",
};

const jest = spawnSync(
  "pnpm",
  [
    "exec",
    "jest",
    "apps/server/test/forms-canonical-posting-http-database.spec.ts",
    "--runInBand",
    "--testTimeout=120000",
  ],
  { cwd: root, env: jestEnv, encoding: "utf8" },
);

console.log(
  JSON.stringify(
    {
      event: probeOk && jest.status === 0 ? "gate_a_local_ok" : "gate_a_local_fail",
      db_probe: probeLine,
      http_integration_exit: jest.status,
    },
    null,
    2,
  ),
);
process.exit(probeOk && jest.status === 0 ? 0 : 1);
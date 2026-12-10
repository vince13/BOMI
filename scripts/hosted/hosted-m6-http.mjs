#!/usr/bin/env node
/** Shared hosted M6 HTTP helpers (no secrets logged). */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { resolveDsamsContext } from "./hosted-m6-resolve-dsams-context.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function apiBase() {
  return (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
}

export function dsamsHttpContext() {
  const ctx = resolveDsamsContext();
  const subject =
    process.env.HOSTED_DSAMS_OPERATOR_SUBJECT?.trim() ??
    ctx.operatorSubject?.trim() ??
    process.env.HOSTED_DSAMS_ADMIN_SUBJECT?.trim() ??
    process.env.HOSTED_SEED_SUBJECT_SUB?.trim() ??
    "";
  return { ...ctx, subject };
}

export function mintJwt(subject) {
  return execFileSync("node", ["scripts/hosted/mint-operator-hs256-jwt.mjs", subject], {
    cwd: root,
    encoding: "utf8",
    env: process.env,
  })
    .split("\n")
    .find((l) => l.startsWith("token="))
    ?.slice(6);
}

export async function apiReq(jwt, tenantId, method, p, body) {
  const res = await fetch(`${apiBase()}${p}`, {
    method,
    headers: {
      authorization: `Bearer ${jwt}`,
      "x-tenant-id": tenantId,
      accept: "application/json",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90_000),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}
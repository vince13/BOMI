#!/usr/bin/env node
/** Resolve D Sams tenant / business / admin actor for M6 hosted scripts. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DEFAULT_TENANT = "b98b020f-3696-4309-bf8d-30870d0890fa";

function readJson(p) {
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

export function resolveDsamsContext() {
  const state = readJson(path.join(root, ".local/d-sams-provision-state.json"));
  const config =
    readJson(
      process.env.HOSTED_DSAMS_CONFIG?.trim() ??
        path.join(root, "docs/pilot/d-sams-production.local.json"),
    ) ?? readJson(path.join(root, "docs/pilot/d-sams-production.local.json"));

  const tenantId =
    process.env.M6_TENANT_ID?.trim() ??
    process.env.HOSTED_DSAMS_TENANT?.trim() ??
    state?.tenantId ??
    config?.tenantId ??
    DEFAULT_TENANT;

  const businessId =
    process.env.M6_BUSINESS_ID?.trim() ??
    process.env.HOSTED_DSAMS_BUSINESS_ID?.trim() ??
    state?.businessId ??
    config?.scope?.scopeId ??
    "";

  const actorId =
    process.env.M6_ACTOR_USER_ACCOUNT_ID?.trim() ??
    process.env.HOSTED_DSAMS_ADMIN_USER_ACCOUNT_ID?.trim() ??
    state?.adminUserAccountId ??
    state?.operatorUserId ??
    "";

  const operatorSubject =
    process.env.HOSTED_DSAMS_OPERATOR_SUBJECT?.trim() ??
    state?.operatorSubject ??
    state?.submitterSubject ??
    "";

  const submitterSubject =
    process.env.HOSTED_DSAMS_SUBMITTER_SUBJECT?.trim() ?? state?.submitterSubject ?? "";

  const adminUserAccountId =
    process.env.HOSTED_DSAMS_ADMIN_USER_ACCOUNT_ID?.trim() ?? state?.adminUserAccountId ?? "";

  const adminUrl =
    process.env.DATABASE_ADMIN_URL?.trim() ?? process.env.DATABASE_URL_ADMIN?.trim() ?? "";

  return {
    tenantId,
    businessId,
    actorId,
    operatorSubject,
    submitterSubject,
    adminUserAccountId,
    adminUrl,
    sources: {
      state: Boolean(state),
      config: Boolean(config),
    },
  };
}

if (process.argv[1]?.endsWith("hosted-m6-resolve-dsams-context.mjs")) {
  console.log(JSON.stringify(resolveDsamsContext(), null, 2));
}

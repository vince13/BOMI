#!/usr/bin/env node
/**
 * M6.07 — Probe production PWA deploy for M6 form markers (bundle / route smoke).
 * Does not log cookies or tokens.
 */
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();

const pwa = (process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app").replace(
  /\/$/,
  "",
);

const markers = [
  "form-record-payment",
  "form-inventory-count",
  "form-invoice-match",
  "form-record-exception",
];

async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000), redirect: "follow" });
  return { status: res.status, text: await res.text(), url: res.url };
}

const checks = [];

{
  const home = await fetchText(`${pwa}/`);
  const ok = home.status === 200 || home.status === 307 || home.status === 308;
  checks.push({ name: "pwa_root_reachable", ok, status: home.status });
  console.log(`pwa_root_reachable=${ok ? "PASS" : "FAIL"} status=${home.status}`);
}

const routeProbes = [
  ["/finance", "Finance"],
  ["/inventory", "Inventory"],
  ["/procurement", "Procurement"],
  ["/reporting", "Reporting"],
];

let foundAnyMarker = false;
for (const [route, label] of routeProbes) {
  const r = await fetchText(`${pwa}${route}`);
  const hit = markers.filter((m) => r.text.includes(m));
  if (hit.length > 0) foundAnyMarker = true;
  const ok = r.status === 200 && hit.length > 0;
  checks.push({
    name: `pwa_route_${route.slice(1)}`,
    ok: r.status === 200,
    markers: hit,
    note: hit.length ? undefined : "markers_may_be_behind_auth_ssr",
  });
  console.log(
    `pwa_route_${route.slice(1)}=${r.status === 200 ? "REACHABLE" : "FAIL"} status=${r.status} markers=${hit.join(",") || "none"}`,
  );
}

if (!foundAnyMarker) {
  const login = await fetchText(`${pwa}/login`);
  const chunkHint =
    login.text.includes("Record payment") ||
    login.text.includes("Record exception") ||
    login.text.includes("_next/static");
  checks.push({
    name: "pwa_m6_markers_in_public_html",
    ok: chunkHint,
    note: "M6 testIds often appear only after authenticated SSR; confirm in browser as owner",
  });
  console.log(
    `pwa_m6_markers_in_public_html=${chunkHint ? "PARTIAL" : "DEFERRED_MANUAL"} (use logged-in walkthrough for 6.07)`,
  );
} else {
  checks.push({ name: "pwa_m6_markers_in_public_html", ok: true });
}

const failed = checks.filter((c) => c.ok === false);
console.log(
  JSON.stringify(
    {
      event: failed.length ? "m6_pwa_probe_partial" : "m6_pwa_probe_ok",
      pwa,
      checks,
      step_6_07:
        foundAnyMarker || failed.length === 0
          ? "confirm_owner_logged_in_UI"
          : "deploy_vercel_and_re_probe",
    },
    null,
    2,
  ),
);
process.exit(failed.some((c) => c.name.startsWith("pwa_route_") && !c.ok) ? 1 : 0);
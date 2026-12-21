// Read-only hosted recruitment smoke checks. Does not submit applications or print secrets.
const phase = process.argv[2] ?? "predeploy";
const api = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/+$/, "");
const pwa = (process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app").replace(/\/+$/, "");
const site = (process.env.DSAMS_SITE_URL ?? "https://dsamsovenandtable.com").replace(/\/+$/, "");

async function probe(name, url, init) {
  const response = await fetch(url, init);
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { name, status: response.status, location: response.headers.get("location"), json, text };
}

const results = [];
function record(ok, name, detail) {
  results.push({ ok, name, detail });
}

const health = await probe("health", `${api}/health`);
record(health.status === 200 && health.json?.status === "ok", "api health", `status=${health.status}`);

const ready = await probe("ready", `${api}/health/ready`);
record(ready.status === 200 && ready.json?.checks?.database_url === "ok", "api ready", `status=${ready.status}`);

const grant = await probe("grant-routing", `${api}/health/grant-routing`);
record(grant.status === 200, "grant routing reachable", `status=${grant.status}`);

const unsignedRecruitment = await probe("unsigned recruitment", `${api}/api/v1/storefront/recruitment/openings`);
const management = await probe("pwa recruitment", `${pwa}/management/recruitment`, { redirect: "manual" });
record(
  management.status === 307 && String(management.location ?? "").includes("/login"),
  "management recruitment requires login",
  `status=${management.status} location=${management.location}`,
);

const openings = await probe("dsams openings", `${site}/api/careers/openings`);
const careers = await probe("dsams careers", `${site}/careers`);
const liveStatus = await probe("dsams storefront status", `${site}/api/storefront/status`);

if (phase === "predeploy") {
  record(
    unsignedRecruitment.status === 404,
    "hosted recruitment routes absent before deploy",
    `status=${unsignedRecruitment.status}`,
  );
  record(
    grant.json?.checks?.commerce_storefront_write_grantable === true,
    "current API still commerce-grantable",
    JSON.stringify(grant.json?.checks ?? {}),
  );
  record(
    careers.status === 200 && /demonstration/i.test(careers.text),
    "live careers still demonstration until D Sams deploy",
    `status=${careers.status}`,
  );
} else if (phase === "post-api") {
  record(
    grant.json?.checks?.recruitment_read_grantable === true,
    "deployed API maps recruitment.read",
    JSON.stringify(grant.json?.checks ?? {}),
  );
  record(
    unsignedRecruitment.status === 401,
    "unsigned recruitment openings rejected",
    `status=${unsignedRecruitment.status} code=${unsignedRecruitment.json?.code ?? ""}`,
  );
  record(
    ready.json?.checks?.recruitment_public_ingress === "disabled",
    "public intake remains disabled",
    `ingress=${ready.json?.checks?.recruitment_public_ingress ?? "missing"}`,
  );
} else if (phase === "post-dsams") {
  record(
    openings.status === 200 || openings.status === 503,
    "D Sams openings BFF is present",
    `status=${openings.status}`,
  );
  record(
    !/demonstration/i.test(careers.text) && !/Submit demonstration application/i.test(careers.text),
    "live careers no longer demonstration",
    `status=${careers.status}`,
  );
  record(
    liveStatus.json?.configured === true,
    "D Sams BFF remains configured",
    JSON.stringify(liveStatus.json ?? {}),
  );
} else {
  throw new Error("Phase must be predeploy, post-api or post-dsams.");
}

const failed = results.filter((item) => !item.ok);
console.log(JSON.stringify({ phase, api, pwa, site, results, passed: results.length - failed.length, failed: failed.length }, null, 2));
if (failed.length) process.exit(1);

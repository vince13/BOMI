#!/usr/bin/env node
/** GET hospitality operational lists on production API using HOSTED_ASSURANCE_ADMIN_JWT. */
const api = process.env.BOMI_API_URL?.replace(/\/$/, "") ?? "https://bomi-gtxf.onrender.com";
const jwt = process.env.HOSTED_ASSURANCE_ADMIN_JWT?.trim();
const business = process.env.HOSTED_ASSURANCE_BUSINESS ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";

if (!jwt) {
  console.error("HOSTED_ASSURANCE_ADMIN_JWT required");
  process.exit(2);
}

const paths = [
  "hosp/room-categories",
  "hosp/rooms",
  "hosp/guests",
  "hosp/reservations",
  "hosp/stays",
];

let failed = 0;
for (const segment of paths) {
  const url = `${api}/api/v1/operational/${segment}?scopeType=business&scopeId=${business}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${jwt}` } });
  const ok = res.status === 200;
  if (!ok) failed += 1;
  console.log(JSON.stringify({ segment, status: res.status, ok }));
}
process.exit(failed ? 1 : 0);
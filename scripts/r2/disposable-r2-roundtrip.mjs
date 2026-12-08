#!/usr/bin/env node
/**
 * Real R2 round-trip when credentials are present. Exits 2 when not configured.
 * Owner executes on staging API machine or CI secret context — not autonomous spend.
 */
import { createHash } from "node:crypto";
import { createR2ObjectStorageFromEnv } from "../../apps/server/dist/infrastructure/storage/create-r2-storage.js";

const tenant = process.env.BOMI_R2_TEST_TENANT?.trim();
const keySuffix = process.env.BOMI_R2_TEST_KEY_SUFFIX?.trim() ?? `probe-${Date.now()}.txt`;

if (!tenant) {
  console.error("Set BOMI_R2_TEST_TENANT to a synthetic tenant UUID.");
  process.exit(2);
}

const storage = createR2ObjectStorageFromEnv(process.env);
if ("ok" in storage && storage.ok === false) {
  console.log(JSON.stringify({ event: "r2.roundtrip_skipped", reason: storage.reason }));
  process.exit(2);
}

const body = Buffer.from("bomi-r2-roundtrip-probe\n", "utf8");
const checksumSha256 = createHash("sha256").update(body).digest("base64");
const objectKey = `${tenant}/evidence/${keySuffix}`;

const intent = await storage.createUploadIntent({
  authorisedTenantId: tenant,
  objectKey,
  contentType: "text/plain",
  byteSize: body.length,
  checksumSha256,
  expiresInSeconds: 300,
});

const put = await fetch(intent.url, { method: "PUT", headers: intent.headers, body });
if (!put.ok) {
  console.error(JSON.stringify({ event: "r2.put_failed", status: put.status }));
  process.exit(1);
}

const read = await storage.createDownloadIntent({
  authorisedTenantId: tenant,
  objectKey,
  expiresInSeconds: 120,
});
const got = await fetch(read.url);
const roundTrip = Buffer.from(await got.arrayBuffer());
const match = got.ok && roundTrip.equals(body);

console.log(
  JSON.stringify({
    event: match ? "r2.roundtrip_ok" : "r2.roundtrip_mismatch",
    objectKey,
    putStatus: put.status,
    getStatus: got.status,
  }),
);
process.exit(match ? 0 : 1);
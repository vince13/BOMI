// Apply BOMI reviewed SQL baseline (0001–0014 + policies + identity/login roles).
// Requires DATABASE_ADMIN_URL pointing at the migration-privileged role (not bomi_app).
import pg from "pg";
import { applyReviewedSqlBaseline } from "./reviewed-sql-baseline.mjs";

const { Client } = pg;
const adminUrl = process.env.DATABASE_ADMIN_URL;

if (!adminUrl) {
  throw new Error("DATABASE_ADMIN_URL is required");
}

const client = new Client({ connectionString: adminUrl });
await client.connect();
try {
  await applyReviewedSqlBaseline(client, { verbose: true });
  const ver = await client.query("SELECT version()");
  console.log("server_version:", ver.rows[0].version.split(",")[0]);
} finally {
  await client.end();
}
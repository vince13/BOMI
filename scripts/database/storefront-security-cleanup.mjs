// Local/ops retention runner for SC-REG. Uses the configured request-path database URL.
// Never run this against a hosted database without separate authorisation.
import pg from "pg";

const connectionString = process.env.DATABASE_URL_APP ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL_APP or DATABASE_URL is required.");
  process.exit(1);
}
const nonceHours = Number.parseInt(process.env.STOREFRONT_NONCE_RETENTION_HOURS ?? "24", 10);
const rateHours = Number.parseInt(process.env.STOREFRONT_RATE_LIMIT_RETENTION_HOURS ?? "48", 10);
const authDays = Number.parseInt(process.env.STOREFRONT_AUTH_EVENT_RETENTION_DAYS ?? "30", 10);

const client = new pg.Client({ connectionString });
try {
  await client.connect();
  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_app");
  const result = await client.query("SELECT * FROM bomi.storefront_security_cleanup($1, $2, $3)", [
    nonceHours,
    rateHours,
    authDays,
  ]);
  await client.query("COMMIT");
  console.log(JSON.stringify({ ok: true, ...result.rows[0] }));
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(
    JSON.stringify({
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}

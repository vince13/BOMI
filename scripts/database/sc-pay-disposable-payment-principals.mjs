/** Create LOGIN principals for SC-PAY disposable adversarial tests (local Docker only). */
import pg from "pg";

export async function ensureDisposablePaymentPrincipals(admin, databaseName) {
  const safeDb = databaseName.replace(/[^a-zA-Z0-9_]/g, "");
  await admin.query(
    `DO $$ BEGIN
       IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_payment_webhook_login') THEN
         CREATE ROLE bomi_payment_webhook_login LOGIN PASSWORD 'webhook_disposable'
           NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
       ELSE
         ALTER ROLE bomi_payment_webhook_login LOGIN PASSWORD 'webhook_disposable';
       END IF;
     END $$`,
  );
  await admin.query(`GRANT CONNECT ON DATABASE ${safeDb} TO bomi_payment_webhook_login`);
  await admin.query(`REVOKE bomi_payment_owner FROM bomi_payment_webhook_login`);
  await admin.query(`GRANT bomi_payment_webhook TO bomi_payment_webhook_login`);
  await admin.query(`GRANT USAGE ON SCHEMA bomi TO bomi_payment_webhook_login`);
  await admin.query(`GRANT USAGE ON SCHEMA public TO bomi_payment_webhook_login`);

  await admin.query(`ALTER ROLE bomi_app LOGIN PASSWORD 'bomi_app_disposable'`);
  await admin.query(`GRANT CONNECT ON DATABASE ${safeDb} TO bomi_app`);
}

export function appPoolUrl(baseUrl) {
  return baseUrl.replace(/\/\/[^@]+@/, "//bomi_app:bomi_app_disposable@");
}

export function webhookPoolUrl(baseUrl) {
  return baseUrl.replace(/\/\/[^@]+@/, "//bomi_payment_webhook_login:webhook_disposable@");
}

/** Dedicated webhook ingress pool (session_user = bomi_payment_webhook_login). */
export async function withWebhookIngress(connectionString, fn) {
  const client = new pg.Client({ connectionString: webhookPoolUrl(connectionString) });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE bomi_payment_webhook");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    await client.end().catch(() => {});
  }
}
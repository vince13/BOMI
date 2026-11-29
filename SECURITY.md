# Security

BOMI stores other companies' financial, workforce, and evidence records. A defect in tenant isolation is a release blocker.

## Reporting

Report a suspected vulnerability to the owner of TechMaloo Analytica Ltd. Do not open a public issue containing exploit detail, client data, or credentials.

## Rules already in force

- PostgreSQL row-level security is mandatory for tenant-owned data. The request path uses `bomi_app`, which cannot bypass it.
- The Supabase service role and the migration connection are not request-path credentials.
- Cloudflare R2 credentials stay on the server. Evidence buckets are private. Access is a short-lived signed URL issued after a BOMI authorisation check.
- A file checksum shows that the stored bytes still match the recorded checksum. It does not prove the event in the file happened.
- Audit rows and original evidence are not updated in place by the application role.
- Anomaly flags are investigation triggers. They are not findings of fraud.

## What a session variable does not solve

`bomi.user_account_id` is set by the API after it verifies a Supabase Auth token. Anyone who can open a `bomi_app` session can set that variable. Treat the application database password as equivalent to application authority. Do not expose Postgres to the public internet, and do not place that password in the browser.

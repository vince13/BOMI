# Render — NestJS Docker (monorepo)

## Required settings

| Setting | Value |
| ------- | ----- |
| **Root Directory** | *(blank — repository root)* |
| **Dockerfile Path** | `apps/server/Dockerfile` |
| **Docker build context** | `.` (repository root) |

If **Root Directory** is `apps/server`, the build context cannot include `pnpm-workspace.yaml`, root `package.json`, or `packages/*`, and the Dockerfile `COPY` steps fail.

Blueprint: repo-root `render.yaml` or `infrastructure/render.yaml` — **do not** set `rootDir` on the service.

## Local verification

From repository root:

```bash
docker build -f apps/server/Dockerfile -t bomi-server:local .
```

## Secrets

Set on the Render service (not in Git): `DATABASE_URL_APP`, `SUPABASE_JWT_SECRET` — use `scripts/hosted/print-staging-server-secrets-for-host.mjs` locally; never commit values.

### Supabase pooler TLS (`pg` + `sslmode=require`)

Node `pg` currently treats `sslmode=require` like **verify-full**. Supabase’s transaction pooler can present a chain that fails with `SELF_SIGNED_CERT_IN_CHAIN`, which Nest surfaces as **503 `database_not_configured`** (pool connect failure). Append **`uselibpqcompat=true`** to the URL query (keep `sslmode=require`) — do **not** switch to `no-verify` unless separately approved.
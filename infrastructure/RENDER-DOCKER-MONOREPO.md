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
# BOMI API

NestJS process for the authoritative API. This package serves `GET /health` and OpenAPI at `/docs`.

Tenant authorisation is implemented as a function and covered by tests. It is not yet mounted on an HTTP route, because membership lookup would otherwise pretend that a database is configured.

R2 signing is implemented and stays inactive until `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET` are present in the server environment. The factory fails closed when they are absent.

```bash
pnpm --filter @bomi/server build
node apps/server/dist/main.js
```

The Bruno collection `bruno/health.bru` calls `GET /health` on port 4000.

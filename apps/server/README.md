# BOMI API

NestJS process for the authoritative API. Currently `AppModule` mounts only `GET /health` and OpenAPI at `/docs`.

Accepted database query/command application modules exist under `src/modules/` (`tenants`, `identity`, `organisation`, `evidence`, `workforce`, `workflow`, `finance`, `procurement`, `food-and-beverage`, `reporting`, `ai`, `hospitality`, `construction`), alongside `openAuthorisedSession` and `verifySupabaseAccessToken` in `src/infrastructure/`. None of these domain modules or the tenant-session flow is mounted on an HTTP route yet; HTTP API wiring awaits owner approval of the Platform Operationalisation governance and scope gate (`docs/implementation/BOMI-IMPL-014-SCOPE.md`).

R2 signing is implemented and stays inactive until `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET` are present in the server environment. The factory fails closed when they are absent.

```bash
pnpm --filter @bomi/server build
node apps/server/dist/main.js
```

The Bruno collection `bruno/health.bru` calls `GET /health` on port 4000.

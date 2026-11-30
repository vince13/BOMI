# BOMI

Business Operations and Management Infrastructure, operated by TechMaloo Analytica Ltd.

You own the business. BOMI provides the management infrastructure to operate it.

BOMI-IMPL-001 and BOMI-IMPL-002 are accepted. The current pointer is the IMPL-003 specification, which is not authorised for coding. The package list is `docs/implementation/implementation-register.md`. Food & Beverage, Hospitality, and Construction are designed as one platform and implemented in that order after the shared platform. No industry module is implemented. Production is not provisioned.

## Source of the plan

The approved planning series is P00–P21. The exported conversations are in `docs/project-history/source/`. The owner directive of 29 November 2026 approves P02, P05, and P10, and selects Vercel, Supabase, and Cloudflare R2. AWS is not a default dependency.

## Applications

| Path          | Responsibility                                                           |
| ------------- | ------------------------------------------------------------------------ |
| `apps/web`    | Next.js progressive web app, hosted on Vercel when a project is approved |
| `apps/server` | NestJS API. The hosting provider is recommended and not yet approved     |

Shared rules for tenant selection live in `packages/permissions`. The database role, reviewed SQL, and row-level security live under `database/`.

## Local checks

```bash
pnpm install
pnpm db:validate
pnpm typecheck
pnpm lint
pnpm test
pnpm test:isolation
pnpm --filter @bomi/web build
```

`pnpm test:isolation` creates and drops a disposable database named `bomi_isolation`. The script starts PostgreSQL itself when `DATABASE_ADMIN_URL` is not already set.

## What this package does not do

It does not deploy production, import client records, connect payments or cameras, or turn on AI. Backend hosting, transactional email, and the monitoring destination still need an owner decision. Those recommendations are in `docs/operations/`.

# BOMI

Business Operations and Management Infrastructure, operated by TechMaloo Analytica Ltd.

You own the business. BOMI provides the management infrastructure to operate it.

This repository is the engineering foundation, package `BOMI-IMPL-001`. It is not a live client system. Food and beverage, hospitality, and construction modules are not implemented here. Production is not provisioned.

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
docker compose -f infrastructure/development/docker-compose.yml up -d
pnpm test:isolation
pnpm --filter @bomi/web build
```

`pnpm test:isolation` needs the local Postgres from the compose file. It creates and drops a disposable database named `bomi_isolation`.

## What this package does not do

It does not deploy production, import client records, connect payments or cameras, or turn on AI. Backend hosting, transactional email, and the monitoring destination still need an owner decision. Those recommendations are in `docs/operations/`.
